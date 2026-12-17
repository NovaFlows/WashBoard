import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// Changement d'adresse e-mail d'un laveur connecté (2026-12-17). Ce qui compte : session et mot de
// passe exigés, le lien part à la NOUVELLE adresse (jamais ailleurs) avec les deux jetons, une
// adresse déjà prise ou un envoi raté ne passe pas pour un succès, et aucun journal ne contient
// l'adresse ni un jeton.

type Lien = { data: { properties: { action_link: string } } | null; error: { code?: string; status?: number; message?: string } | null }

const JETON_NOUVELLE = 'n'.repeat(56)
const JETON_ANCIENNE = 'a'.repeat(56)
const lienDe = (jeton: string): Lien => ({ data: { properties: { action_link: `https://projet.supabase.co/auth/v1/verify?token=${jeton}&type=email_change&redirect_to=x` } }, error: null })

let plan: {
  utilisateur: { id: string; email: string | null } | null
  motDePasse: boolean
  nouvelle: Lien
  ancienne: Lien
  envoi: { error: { name: string } | null } | Error
  note: { error: { code?: string } | null }
}
const notes: { id: string; attributs: unknown }[] = []
const demandesLien: { type: string; email: string; newEmail: string }[] = []
const motsDePasseEssayes: string[] = []

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: plan.utilisateur } }) } }),
}))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: {
      signInWithPassword: async ({ password }: { password: string }) => {
        motsDePasseEssayes.push(password)
        return plan.motDePasse ? { data: { session: {} }, error: null } : { data: {}, error: { code: 'invalid_credentials' } }
      },
      signOut: async () => ({}),
    },
  }),
}))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    auth: {
      admin: {
        generateLink: async (p: { type: string; email: string; newEmail: string }) => {
          demandesLien.push(p)
          return p.type === 'email_change_new' ? plan.nouvelle : plan.ancienne
        },
        updateUserById: async (id: string, attributs: unknown) => {
          notes.push({ id, attributs })
          return plan.note
        },
      },
    },
  }),
}))
const { sendChangementEmail, sendAlerteChangementEmail } = vi.hoisted(() => ({ sendChangementEmail: vi.fn(), sendAlerteChangementEmail: vi.fn() }))
vi.mock('@/lib/email', () => ({ sendChangementEmail, sendAlerteChangementEmail }))
const { journal } = vi.hoisted(() => ({ journal: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }))
vi.mock('@/lib/logger', () => ({ logger: journal }))

const { POST } = await import('./route')

const ORIGINE = 'https://www.washboard.fr'
const ACTUELLE = 'laveur@exemple.fr'
let n = 0

function requete(corps: unknown, { origin = ORIGINE, type = 'application/json', ip }: { origin?: string | null; type?: string; ip?: string } = {}) {
  const headers: Record<string, string> = { 'content-type': type, 'x-forwarded-for': ip ?? `10.8.${++n % 250}.${Math.floor(n / 250) + 1}` }
  if (origin) headers.origin = origin
  return new NextRequest(`${ORIGINE}/api/washer/email`, { method: 'POST', headers, body: typeof corps === 'string' ? corps : JSON.stringify(corps) })
}

/** Un compte et une adresse visée neufs à chaque test : les compteurs de limitation sont en mémoire. */
function nouvelleSerie() {
  n += 1000
  return { id: `user-${n}`, cible: `nouvelle${n}@exemple.fr` }
}

let serie: ReturnType<typeof nouvelleSerie>

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_APP_URL', ORIGINE)
  serie = nouvelleSerie()
  plan = {
    utilisateur: { id: serie.id, email: ACTUELLE },
    motDePasse: true,
    nouvelle: lienDe(JETON_NOUVELLE),
    ancienne: lienDe(JETON_ANCIENNE),
    envoi: { error: null },
    note: { error: null },
  }
  notes.length = 0
  demandesLien.length = 0
  motsDePasseEssayes.length = 0
  sendChangementEmail.mockReset().mockImplementation(async () => {
    if (plan.envoi instanceof Error) throw plan.envoi
    return plan.envoi
  })
  sendAlerteChangementEmail.mockReset().mockResolvedValue({ error: null })
  journal.error.mockClear(); journal.warn.mockClear(); journal.info.mockClear()
})

const corpsValide = () => ({ email: serie.cible, motDePasse: 'bon-mot-de-passe' })

describe('POST /api/washer/email', () => {
  it('refuse une origine étrangère ou un corps qui n’est pas du JSON (403)', async () => {
    expect((await POST(requete(corpsValide(), { origin: 'https://attaquant.tld' }))).status).toBe(403)
    expect((await POST(requete(corpsValide(), { origin: null }))).status).toBe(403)
    expect((await POST(requete(corpsValide(), { type: 'text/plain' }))).status).toBe(403)
    expect(sendChangementEmail).not.toHaveBeenCalled()
  })

  it('sans session : 401, rien n’est lu ni envoyé', async () => {
    plan.utilisateur = null
    const res = await POST(requete(corpsValide()))
    expect(res.status).toBe(401)
    expect(motsDePasseEssayes).toEqual([])
    expect(demandesLien).toEqual([])
    expect(sendChangementEmail).not.toHaveBeenCalled()
  })

  it('compte employé : refusé, son adresse est technique', async () => {
    plan.utilisateur = { id: serie.id, email: 'lea.k7m2@employes.washboard.fr' }
    const res = await POST(requete(corpsValide()))
    expect(res.status).toBe(403)
    expect(sendChangementEmail).not.toHaveBeenCalled()
  })

  it('session sans adresse : refusée de la même façon', async () => {
    plan.utilisateur = { id: serie.id, email: null }
    expect((await POST(requete(corpsValide()))).status).toBe(403)
  })

  it('adresse invalide : 400 en français, sans toucher au mot de passe', async () => {
    for (const email of [undefined, '', 'pas-une-adresse', 42, 'a@b']) {
      const res = await POST(requete({ email, motDePasse: 'x' }))
      expect(res.status).toBe(400)
      expect((await res.json()).error).toBe('Adresse e-mail invalide.')
    }
    expect(motsDePasseEssayes).toEqual([])
  })

  it('corps illisible : traité comme une adresse invalide', async () => {
    const res = await POST(requete('{pas du json'))
    expect(res.status).toBe(400)
  })

  it('adresse identique à l’actuelle (casse ignorée) : 400', async () => {
    const res = await POST(requete({ email: ' LAVEUR@exemple.FR ', motDePasse: 'x' }))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('C’est déjà votre adresse e-mail.')
    expect(sendChangementEmail).not.toHaveBeenCalled()
  })

  it('mot de passe faux ou absent : 400, aucun lien fabriqué ni envoyé', async () => {
    plan.motDePasse = false
    const faux = await POST(requete(corpsValide()))
    expect(faux.status).toBe(400)
    expect((await faux.json()).error).toBe('Mot de passe actuel incorrect.')
    const absent = await POST(requete({ email: serie.cible }))
    expect(absent.status).toBe(400)
    expect(demandesLien).toEqual([])
    expect(sendChangementEmail).not.toHaveBeenCalled()
  })

  it('le mot de passe est vérifié sur l’adresse ACTUELLE du compte, pas sur celle du corps', async () => {
    await POST(requete({ ...corpsValide(), motDePasse: 'bon-mot-de-passe' }))
    expect(motsDePasseEssayes).toEqual(['bon-mot-de-passe'])
  })

  it('adresse déjà portée par un autre compte : 409, message clair, rien d’envoyé', async () => {
    plan.nouvelle = { data: null, error: { code: 'email_exists', status: 422, message: 'A user with this email address has already been registered' } }
    const res = await POST(requete(corpsValide()))
    expect(res.status).toBe(409)
    const { error } = await res.json()
    expect(error).toBe('Cette adresse e-mail est déjà associée à un compte.')
    expect(error).not.toMatch(/supabase|registered|422/i)
    expect(sendChangementEmail).not.toHaveBeenCalled()
    expect(demandesLien.map(d => d.type)).toEqual(['email_change_new'])
  })

  it('panne de Supabase à la fabrication du lien : 502, journalisée sans l’adresse', async () => {
    plan.nouvelle = { data: null, error: { code: 'unexpected_failure', status: 500, message: `échec pour ${serie.cible}` } }
    const res = await POST(requete(corpsValide()))
    expect(res.status).toBe(502)
    expect((await res.json()).error).toBe('L’envoi a échoué. Réessayez dans quelques instants.')
    expect(sendChangementEmail).not.toHaveBeenCalled()
    expect(JSON.stringify(journal.error.mock.calls)).not.toContain(serie.cible)
  })

  it('panne sur le second lien : 502', async () => {
    plan.ancienne = { data: null, error: { code: 'unexpected_failure', status: 500 } }
    const res = await POST(requete(corpsValide()))
    expect(res.status).toBe(502)
    expect(sendChangementEmail).not.toHaveBeenCalled()
  })

  it('lien sans jeton lisible : 502 plutôt qu’un e-mail inutilisable', async () => {
    plan.nouvelle = { data: { properties: { action_link: 'https://projet.supabase.co/auth/v1/verify?type=email_change' } }, error: null }
    const res = await POST(requete(corpsValide()))
    expect(res.status).toBe(502)
    expect(sendChangementEmail).not.toHaveBeenCalled()
    expect(journal.error).toHaveBeenCalledWith('washer.email.jeton_illisible', expect.any(Object))
  })

  it('échec de Resend : 502, journalisé sans l’adresse', async () => {
    plan.envoi = { error: { name: 'validation_error' } }
    const res = await POST(requete(corpsValide()))
    expect(res.status).toBe(502)
    expect((await res.json()).error).toBe('L’envoi a échoué. Réessayez dans quelques instants.')
    expect(journal.error).toHaveBeenCalledWith('washer.email.envoi_failed', { userId: serie.id, erreur: 'validation_error' })
    expect(JSON.stringify(journal.error.mock.calls)).not.toContain(serie.cible)
  })

  it('Resend qui lève : 502 également', async () => {
    plan.envoi = new TypeError('réseau')
    const res = await POST(requete(corpsValide()))
    expect(res.status).toBe(502)
    expect(journal.error).toHaveBeenCalledWith('washer.email.envoi_failed', { userId: serie.id, erreur: 'TypeError' })
  })

  it('succès : le lien part à la nouvelle adresse seulement, avec les deux jetons', async () => {
    const res = await POST(requete({ email: `  ${serie.cible.toUpperCase()} `, motDePasse: 'bon-mot-de-passe' }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true })

    expect(demandesLien).toEqual([
      { type: 'email_change_new', email: ACTUELLE, newEmail: serie.cible },
      { type: 'email_change_current', email: ACTUELLE, newEmail: serie.cible },
    ])
    expect(sendChangementEmail).toHaveBeenCalledOnce()
    const envoi = sendChangementEmail.mock.calls[0][0] as { to: string; lien: string; appUrl: string }
    expect(envoi.to).toBe(serie.cible)
    expect(envoi.appUrl).toBe(ORIGINE)
    const lien = new URL(envoi.lien)
    expect(lien.origin + lien.pathname).toBe(`${ORIGINE}/changer-email`)
    expect(lien.searchParams.get('n')).toBe(JETON_NOUVELLE)
    expect(lien.searchParams.get('a')).toBe(JETON_ANCIENNE)
  })

  it('succès : ni adresse ni jeton dans les journaux', async () => {
    await POST(requete(corpsValide()))
    const tout = JSON.stringify([journal.info.mock.calls, journal.warn.mock.calls, journal.error.mock.calls])
    expect(tout).not.toContain(serie.cible)
    expect(tout).not.toContain(ACTUELLE)
    expect(tout).not.toContain(JETON_NOUVELLE)
    expect(tout).not.toContain(JETON_ANCIENNE)
    expect(journal.info).toHaveBeenCalledWith('washer.email.lien_envoye', { userId: serie.id })
  })

  it('succès : l’ancienne adresse est prévenue, sans lien, avec la nouvelle adresse masquée', async () => {
    const res = await POST(requete(corpsValide()))
    expect(res.status).toBe(200)
    expect(sendAlerteChangementEmail).toHaveBeenCalledOnce()
    const alerte = sendAlerteChangementEmail.mock.calls[0][0] as { to: string; adresseMasquee: string }
    expect(alerte.to).toBe(ACTUELLE)
    expect(alerte.adresseMasquee).toBe(`n***@exemple.fr`)
    expect(JSON.stringify(alerte)).not.toContain(serie.cible)
    expect(JSON.stringify(alerte)).not.toContain(JETON_NOUVELLE)
  })

  it('succès : l’adresse d’avant est notée côté serveur pour le second avis', async () => {
    await POST(requete(corpsValide()))
    expect(notes).toEqual([{ id: serie.id, attributs: { app_metadata: { adresse_avant_changement: ACTUELLE } } }])
  })

  it('rien n’est noté quand rien n’est parti vers la nouvelle adresse', async () => {
    plan.envoi = { error: { name: 'validation_error' } }
    await POST(requete(corpsValide()))
    expect(notes).toEqual([])
  })

  it('note impossible : la demande réussit quand même, l’échec est journalisé sans adresse', async () => {
    plan.note = { error: { code: 'unexpected_failure' } }
    expect((await POST(requete(corpsValide()))).status).toBe(200)
    expect(journal.warn).toHaveBeenCalledWith('washer.email.adresse_avant_non_notee', { userId: serie.id, code: 'unexpected_failure' })
    expect(JSON.stringify(journal.warn.mock.calls)).not.toContain(ACTUELLE)
  })

  it('l’ancienne adresse n’est pas prévenue quand rien n’est parti vers la nouvelle', async () => {
    plan.motDePasse = false
    await POST(requete(corpsValide()))
    plan.motDePasse = true
    plan.nouvelle = { data: null, error: { code: 'email_exists', status: 422 } }
    await POST(requete({ email: `autre${n}@exemple.fr`, motDePasse: 'x' }))
    plan.nouvelle = lienDe(JETON_NOUVELLE)
    plan.envoi = { error: { name: 'validation_error' } }
    await POST(requete({ email: `encore${n}@exemple.fr`, motDePasse: 'x' }))
    expect(sendAlerteChangementEmail).not.toHaveBeenCalled()
  })

  it('l’avertissement raté ne bloque pas le changement, mais se voit dans les journaux', async () => {
    sendAlerteChangementEmail.mockResolvedValueOnce({ error: { name: 'validation_error' } })
    expect((await POST(requete(corpsValide()))).status).toBe(200)
    expect(journal.warn).toHaveBeenCalledWith('washer.email.alerte_ancienne_failed', { userId: serie.id, erreur: 'validation_error' })

    plan.utilisateur = { id: `${serie.id}-bis`, email: ACTUELLE }
    sendAlerteChangementEmail.mockRejectedValueOnce(new TypeError('réseau'))
    expect((await POST(requete({ email: `autre${n}@exemple.fr`, motDePasse: 'x' }))).status).toBe(200)
    expect(journal.warn).toHaveBeenCalledWith('washer.email.alerte_ancienne_failed', { userId: `${serie.id}-bis`, erreur: 'TypeError' })
    expect(JSON.stringify(journal.warn.mock.calls)).not.toContain(ACTUELLE)
  })

  describe('anti-abus', () => {
    it('par compte : au plus 5 demandes par heure, la 6e est refusée avant tout contrôle', async () => {
      plan.motDePasse = false
      for (let i = 0; i < 5; i++) expect((await POST(requete({ email: `essai${n}-${i}@exemple.fr`, motDePasse: 'x' }))).status).toBe(400)
      const essaisAvant = motsDePasseEssayes.length
      const res = await POST(requete({ email: `essai${n}-6@exemple.fr`, motDePasse: 'x' }))
      expect(res.status).toBe(429)
      expect((await res.json()).error).toBe('Trop de tentatives. Réessayez dans une heure.')
      expect(motsDePasseEssayes.length).toBe(essaisAvant)
      expect(journal.warn).toHaveBeenCalledWith('washer.email.rate_limited', { userId: serie.id })
    })

    it('par adresse IP : au plus 20 demandes par heure, tous comptes confondus', async () => {
      const ip = `10.9.${n % 250}.1`
      for (let i = 0; i < 20; i++) {
        plan.utilisateur = { id: `ip-${n}-${i}`, email: ACTUELLE }
        expect((await POST(requete({ email: `ip${n}-${i}@exemple.fr`, motDePasse: 'x' }, { ip }))).status).toBe(200)
      }
      plan.utilisateur = { id: `ip-${n}-dernier`, email: ACTUELLE }
      expect((await POST(requete({ email: `ip${n}-dernier@exemple.fr`, motDePasse: 'x' }, { ip }))).status).toBe(429)
    })

    it('par adresse visée : un mot de passe faux ne consomme pas le plafond de la boîte visée', async () => {
      plan.motDePasse = false
      for (let i = 0; i < 4; i++) {
        plan.utilisateur = { id: `${serie.id}-faux-${i}`, email: ACTUELLE }
        expect((await POST(requete(corpsValide()))).status).toBe(400)
      }
      plan.motDePasse = true
      plan.utilisateur = { id: `${serie.id}-vrai`, email: ACTUELLE }
      expect((await POST(requete(corpsValide()))).status).toBe(200)
    })

    it('par adresse visée : au plus 3 envois par heure vers une même boîte, même depuis plusieurs comptes', async () => {
      const base = serie.id
      for (let i = 0; i < 3; i++) {
        plan.utilisateur = { id: `${base}-${i}`, email: ACTUELLE }
        expect((await POST(requete(corpsValide()))).status).toBe(200)
      }
      plan.utilisateur = { id: `${base}-4`, email: ACTUELLE }
      const res = await POST(requete(corpsValide()))
      expect(res.status).toBe(429)
      expect(sendChangementEmail).toHaveBeenCalledTimes(3)
      expect(journal.warn).toHaveBeenCalledWith('washer.email.rate_limited_cible', { userId: `${base}-4` })
    })
  })
})
