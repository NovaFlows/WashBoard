import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// Application du changement d'adresse. Ce qui compte : seul un POST de même origine consomme les
// jetons (le GET et le HEAD des analyseurs de liens ne font rien), les deux jetons sont présentés à
// Supabase côté serveur, l'adresse n'est donnée pour changée que si Supabase l'a appliquée (session
// rendue), toutes les sessions sont fermées ensuite, l'ancienne adresse est prévenue sans bloquer le
// changement, et le journal ne porte ni jeton ni adresse.

type Reponse = { data: { session: unknown; user: { id: string; email?: string; app_metadata?: Record<string, unknown> } | null }; error: { code?: string } | null }

const { verifyOtp, signOut, creerClient } = vi.hoisted(() => {
  const verifyOtp = vi.fn()
  const signOut = vi.fn()
  return { verifyOtp, signOut, creerClient: vi.fn(() => ({ auth: { verifyOtp, signOut } })) }
})
vi.mock('@supabase/supabase-js', () => ({ createClient: creerClient }))
const { updateUserById } = vi.hoisted(() => ({ updateUserById: vi.fn() }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ auth: { admin: { updateUserById } } }) }))
const { sendAlerte } = vi.hoisted(() => ({ sendAlerte: vi.fn() }))
vi.mock('@/lib/email', () => ({ sendAlerteChangementEmail: sendAlerte }))
const { journal } = vi.hoisted(() => ({ journal: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }))
vi.mock('@/lib/logger', () => ({ logger: journal }))

const route = await import('./route')
const { POST } = route

const ORIGINE = 'https://www.washboard.fr'
const NOUVELLE = 'n'.repeat(56)
const ANCIENNE = 'a'.repeat(56)
// Réponse réelle de Supabase à la 1re confirmation : un utilisateur partiel, sans identifiant ni session.
const EN_ATTENTE: Reponse = { data: { session: null, user: null }, error: null }
const APPLIQUE: Reponse = { data: { session: { access_token: 'x' }, user: { id: 'u1', email: 'nouveau@exemple.fr', app_metadata: { adresse_avant_changement: 'ancien@exemple.fr' } } }, error: null }
const APPLIQUE_SANS_NOTE: Reponse = { data: { session: { access_token: 'x' }, user: { id: 'u1', email: 'nouveau@exemple.fr', app_metadata: {} } }, error: null }
const REFUSE: Reponse = { data: { session: null, user: null }, error: { code: 'otp_expired' } }

let n = 0
function formulaire(champs: Record<string, string>, { origin = ORIGINE, ip }: { origin?: string | null; ip?: string } = {}) {
  const headers: Record<string, string> = { 'content-type': 'application/x-www-form-urlencoded', 'x-forwarded-for': ip ?? `10.7.${++n % 250}.${Math.floor(n / 250) + 1}` }
  if (origin) headers.origin = origin
  return new NextRequest(`${ORIGINE}/auth/changer-email`, { method: 'POST', headers, body: new URLSearchParams(champs).toString() })
}
const valide = { n: NOUVELLE, a: ANCIENNE }

/** Où mène la réponse : statut 303 et page de résultat. */
async function ouvrir(requete: NextRequest): Promise<string> {
  const res = await POST(requete)
  expect(res.status).toBe(303)
  const lieu = new URL(res.headers.get('location')!)
  return lieu.pathname + lieu.search
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_APP_URL', ORIGINE)
  verifyOtp.mockReset()
  signOut.mockReset().mockResolvedValue({ error: null })
  sendAlerte.mockReset().mockResolvedValue({ error: null })
  updateUserById.mockReset().mockResolvedValue({ error: null })
  creerClient.mockClear()
  journal.error.mockClear(); journal.warn.mockClear(); journal.info.mockClear()
})

describe('POST /auth/changer-email', () => {
  it('changement sécurisé : la 1re confirmation n’applique rien, la 2e applique', async () => {
    verifyOtp.mockResolvedValueOnce(EN_ATTENTE).mockResolvedValueOnce(APPLIQUE)
    expect(await ouvrir(formulaire(valide))).toBe('/changer-email?resultat=ok')
    expect(verifyOtp.mock.calls.map(c => c[0])).toEqual([
      { token_hash: NOUVELLE, type: 'email_change' },
      { token_hash: ANCIENNE, type: 'email_change' },
    ])
    expect(journal.info).toHaveBeenCalledWith('auth.changer_email.adresse_changee', { userId: 'u1' })
  })

  it('ferme toutes les sessions du compte une fois le changement appliqué', async () => {
    verifyOtp.mockResolvedValueOnce(EN_ATTENTE).mockResolvedValueOnce(APPLIQUE)
    await ouvrir(formulaire(valide))
    expect(signOut).toHaveBeenCalledOnce()
    expect(signOut).toHaveBeenCalledWith({ scope: 'global' })
  })

  it('une fermeture de sessions ratée ne défait pas le changement mais se voit dans les journaux', async () => {
    verifyOtp.mockResolvedValueOnce(EN_ATTENTE).mockResolvedValueOnce(APPLIQUE)
    signOut.mockResolvedValueOnce({ error: { code: 'session_not_found' } })
    expect(await ouvrir(formulaire(valide))).toBe('/changer-email?resultat=ok')
    expect(journal.error).toHaveBeenCalledWith('auth.changer_email.deconnexion_failed', { userId: 'u1', code: 'session_not_found' })
  })

  it('efface la note de l’ancienne adresse une fois l’avis parti', async () => {
    verifyOtp.mockResolvedValueOnce(EN_ATTENTE).mockResolvedValueOnce(APPLIQUE)
    await ouvrir(formulaire(valide))
    expect(updateUserById).toHaveBeenCalledWith('u1', { app_metadata: { adresse_avant_changement: null } })
  })

  it('nettoyage raté (réponse en erreur ou exception) : le changement reste appliqué, l’échec est journalisé', async () => {
    verifyOtp.mockResolvedValueOnce(EN_ATTENTE).mockResolvedValueOnce(APPLIQUE)
    updateUserById.mockResolvedValueOnce({ error: { code: 'unexpected_failure' } })
    expect(await ouvrir(formulaire(valide))).toBe('/changer-email?resultat=ok')
    expect(journal.warn).toHaveBeenCalledWith('auth.changer_email.nettoyage_failed', { userId: 'u1', code: 'unexpected_failure' })

    verifyOtp.mockResolvedValueOnce(EN_ATTENTE).mockResolvedValueOnce(APPLIQUE)
    updateUserById.mockRejectedValueOnce(new TypeError('réseau'))
    expect(await ouvrir(formulaire(valide))).toBe('/changer-email?resultat=ok')
    expect(journal.warn).toHaveBeenCalledWith('auth.changer_email.nettoyage_failed', { userId: 'u1', erreur: 'TypeError' })
  })

  it('aucune note d’ancienne adresse : changement appliqué, rien n’est envoyé, c’est journalisé', async () => {
    verifyOtp.mockResolvedValueOnce(EN_ATTENTE).mockResolvedValueOnce(APPLIQUE_SANS_NOTE)
    expect(await ouvrir(formulaire(valide))).toBe('/changer-email?resultat=ok')
    expect(sendAlerte).not.toHaveBeenCalled()
    expect(updateUserById).not.toHaveBeenCalled()
    expect(journal.warn).toHaveBeenCalledWith('auth.changer_email.ancienne_adresse_inconnue', { userId: 'u1' })
  })

  it('prévient l’ancienne adresse (sans lien), avec la nouvelle adresse masquée', async () => {
    verifyOtp.mockResolvedValueOnce(EN_ATTENTE).mockResolvedValueOnce(APPLIQUE)
    await ouvrir(formulaire(valide))
    expect(sendAlerte).toHaveBeenCalledOnce()
    expect(sendAlerte).toHaveBeenCalledWith({ to: 'ancien@exemple.fr', adresseMasquee: 'n***@exemple.fr', appliquee: true })
  })

  it('l’avertissement raté (réponse en erreur ou exception) ne bloque pas le changement', async () => {
    verifyOtp.mockResolvedValueOnce(EN_ATTENTE).mockResolvedValueOnce(APPLIQUE)
    sendAlerte.mockResolvedValueOnce({ error: { name: 'validation_error' } })
    expect(await ouvrir(formulaire(valide))).toBe('/changer-email?resultat=ok')
    expect(journal.warn).toHaveBeenCalledWith('auth.changer_email.alerte_ancienne_failed', { userId: 'u1', erreur: 'validation_error' })

    verifyOtp.mockResolvedValueOnce(EN_ATTENTE).mockResolvedValueOnce(APPLIQUE)
    sendAlerte.mockRejectedValueOnce(new TypeError('réseau'))
    expect(await ouvrir(formulaire(valide))).toBe('/changer-email?resultat=ok')
    expect(journal.warn).toHaveBeenCalledWith('auth.changer_email.alerte_ancienne_failed', { userId: 'u1', erreur: 'TypeError' })
    expect(JSON.stringify(journal.warn.mock.calls)).not.toContain('exemple.fr')
  })

  it('réglage sans double confirmation : la 1re suffit, la 2e n’est pas présentée', async () => {
    verifyOtp.mockResolvedValueOnce(APPLIQUE)
    expect(await ouvrir(formulaire(valide))).toBe('/changer-email?resultat=ok')
    expect(verifyOtp).toHaveBeenCalledTimes(1)
    expect(signOut).toHaveBeenCalledWith({ scope: 'global' })
    expect(sendAlerte).toHaveBeenCalledOnce()
  })

  it('jeton refusé (déjà servi, expiré) : page « lien non valable », aucune session fermée ni message', async () => {
    verifyOtp.mockResolvedValueOnce(REFUSE)
    expect(await ouvrir(formulaire(valide))).toBe('/changer-email?resultat=invalide')
    expect(journal.warn).toHaveBeenCalledWith('auth.changer_email.lien_invalide', { code: 'otp_expired' })
    expect(signOut).not.toHaveBeenCalled()
    expect(sendAlerte).not.toHaveBeenCalled()
  })

  it('rejeu après un succès : refusé, rien de plus ne part', async () => {
    verifyOtp.mockResolvedValueOnce(EN_ATTENTE).mockResolvedValueOnce(APPLIQUE).mockResolvedValueOnce(REFUSE)
    await ouvrir(formulaire(valide))
    expect(await ouvrir(formulaire(valide))).toBe('/changer-email?resultat=invalide')
    expect(sendAlerte).toHaveBeenCalledOnce()
    expect(signOut).toHaveBeenCalledOnce()
  })

  it('second jeton refusé : jamais présenté comme un succès', async () => {
    verifyOtp.mockResolvedValueOnce(EN_ATTENTE).mockResolvedValueOnce(REFUSE)
    expect(await ouvrir(formulaire(valide))).toBe('/changer-email?resultat=invalide')
    expect(signOut).not.toHaveBeenCalled()
  })

  it('jetons acceptés mais rien d’appliqué : signalé comme erreur, pas comme succès', async () => {
    verifyOtp.mockResolvedValue(EN_ATTENTE)
    expect(await ouvrir(formulaire(valide))).toBe('/changer-email?resultat=invalide')
    expect(journal.error).toHaveBeenCalledWith('auth.changer_email.non_applique', {})
  })

  it('jeton absent ou mal formé : Supabase n’est pas appelé', async () => {
    const cas: Record<string, string>[] = [{}, { n: NOUVELLE }, { a: ANCIENNE }, { n: 'court', a: ANCIENNE }, { n: NOUVELLE, a: `${'a'.repeat(30)}&x=1` }]
    for (const champs of cas) {
      expect(await ouvrir(formulaire(champs))).toBe('/changer-email?resultat=invalide')
    }
    expect(creerClient).not.toHaveBeenCalled()
    expect(verifyOtp).not.toHaveBeenCalled()
  })

  it('origine étrangère ou absente : refusé, aucun jeton consommé', async () => {
    expect(await ouvrir(formulaire(valide, { origin: 'https://attaquant.tld' }))).toBe('/changer-email?resultat=invalide')
    expect(await ouvrir(formulaire(valide, { origin: null }))).toBe('/changer-email?resultat=invalide')
    expect(verifyOtp).not.toHaveBeenCalled()
  })

  it('corps qui n’est pas un formulaire : refusé', async () => {
    const requete = new NextRequest(`${ORIGINE}/auth/changer-email`, { method: 'POST', headers: { origin: ORIGINE, 'content-type': 'application/json', 'x-forwarded-for': `10.5.${++n % 250}.1` }, body: '{}' })
    expect(await ouvrir(requete)).toBe('/changer-email?resultat=invalide')
    expect(verifyOtp).not.toHaveBeenCalled()
  })

  it('le client Supabase ne garde aucune session', async () => {
    verifyOtp.mockResolvedValueOnce(EN_ATTENTE).mockResolvedValueOnce(APPLIQUE)
    await ouvrir(formulaire(valide))
    expect((creerClient.mock.calls[0] as unknown[])[2]).toEqual({ auth: { persistSession: false, autoRefreshToken: false } })
  })

  it('aucun jeton ni adresse dans les journaux', async () => {
    verifyOtp.mockResolvedValueOnce(REFUSE)
    await ouvrir(formulaire(valide))
    verifyOtp.mockResolvedValueOnce(EN_ATTENTE).mockResolvedValueOnce(APPLIQUE)
    await ouvrir(formulaire(valide))
    const tout = JSON.stringify([journal.info.mock.calls, journal.warn.mock.calls, journal.error.mock.calls])
    expect(tout).not.toContain(NOUVELLE)
    expect(tout).not.toContain(ANCIENNE)
    expect(tout).not.toContain('exemple.fr')
  })

  it('au-delà de 30 essais par quart d’heure depuis une même adresse IP : page « lien non valable »', async () => {
    verifyOtp.mockResolvedValue(REFUSE)
    const ip = `10.6.${n % 250}.9`
    for (let i = 0; i < 30; i++) await POST(formulaire(valide, { ip }))
    expect(verifyOtp).toHaveBeenCalledTimes(30)
    expect(await ouvrir(formulaire(valide, { ip }))).toBe('/changer-email?resultat=invalide')
    expect(verifyOtp).toHaveBeenCalledTimes(30)
    expect(journal.warn).toHaveBeenCalledWith('auth.changer_email.rate_limited', {})
  })

  it('pas de GET ni de HEAD : l’ouverture du lien par un analyseur de messagerie ne consomme rien', () => {
    expect('GET' in route).toBe(false)
    expect('HEAD' in route).toBe(false)
    expect(verifyOtp).not.toHaveBeenCalled()
  })
})
