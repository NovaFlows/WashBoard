import { createHash } from 'crypto'
import { describe, expect, it } from 'vitest'
import { couperConnexion, creerCode, echangerCode, listerConnexions, porteurDuJeton, renouveler } from './connexions'
import { fauxAdmin } from './fauxAdmin.test-aide'
import { DUREE_ACCES_S, DUREE_CODE_MS, INACTIVITE_MAX_MS, TOLERANCE_RENOUVELLEMENT_MS, type DemandeAutorisation } from './regles'

const V = 'v'.repeat(50)
const T0 = Date.parse('2026-12-26T10:00:00Z')
const demande: DemandeAutorisation = { service: 'claude', clientId: 'client', adresseRetour: 'https://claude.ai/api/mcp/auth_callback', defi: createHash('sha256').update(V).digest('base64url'), etat: 's' }
const echange = (code: string, plus = {}) => ({ code, clientId: 'client', adresseRetour: demande.adresseRetour, verificateur: V, ...plus })

async function relier(admin = fauxAdmin({}), washerId = 'w1') {
  const code = await creerCode(admin, { washerId, userId: `u-${washerId}`, demande, peutModifier: true }, T0)
  const jetons = await echangerCode(admin, echange(code), T0 + 1000)
  return { admin, code, jetons: jetons! }
}

describe('connexion d’un assistant', () => {
  it('ouvre un accès pour le bon laveur, sans garder de jeton lisible en base', async () => {
    const tables: Record<string, Record<string, unknown>[]> = {}
    const { admin, jetons } = await relier(fauxAdmin(tables))
    expect(await porteurDuJeton(admin, `Bearer ${jetons.access_token}`, T0 + 2000)).toMatchObject({ washer_id: 'w1', user_id: 'u-w1', peut_modifier: true })
    expect(JSON.stringify(tables)).not.toContain(jetons.access_token)
    expect(JSON.stringify(tables)).not.toContain(jetons.refresh_token)
  })
  it('refuse un jeton absent, inventé ou expiré', async () => {
    const { admin, jetons } = await relier()
    expect(await porteurDuJeton(admin, null)).toBeNull()
    expect(await porteurDuJeton(admin, `Bearer wba_${'x'.repeat(43)}`)).toBeNull()
    expect(await porteurDuJeton(admin, `Bearer ${jetons.refresh_token}`)).toBeNull()
    expect(await porteurDuJeton(admin, `Bearer ${jetons.access_token}`, T0 + DUREE_ACCES_S * 1000 + 5000)).toBeNull()
  })
  it.each([
    ['mauvais vérificateur', { verificateur: 'z'.repeat(50) }], ['autre client', { clientId: 'autre' }], ['autre adresse', { adresseRetour: 'https://claude.com/api/mcp/auth_callback' }], ['code inconnu', { code: 'wbc_non' }],
  ])('refuse l’échange : %s', async (_, plus) => {
    const admin = fauxAdmin({})
    const code = await creerCode(admin, { washerId: 'w1', userId: 'u', demande, peutModifier: false }, T0)
    expect(await echangerCode(admin, echange(code, plus), T0 + 1000)).toBeNull()
  })
  it('refuse un code expiré, et coupe l’accès si un code est présenté deux fois', async () => {
    const admin = fauxAdmin({})
    const vieux = await creerCode(admin, { washerId: 'w1', userId: 'u', demande, peutModifier: false }, T0)
    expect(await echangerCode(admin, echange(vieux), T0 + DUREE_CODE_MS + 1)).toBeNull()
    const r = await relier()
    expect(await echangerCode(r.admin, echange(r.code), T0 + 3000)).toBeNull()
    expect(await porteurDuJeton(r.admin, `Bearer ${r.jetons.access_token}`, T0 + 4000)).toBeNull()
    expect(await echangerCode(r.admin, echange(r.code), T0 + 5000)).toBeNull()
  })
  it('relier de nouveau remplace l’ancienne connexion, sans toucher à celle d’un autre laveur', async () => {
    const admin = fauxAdmin({})
    const a = await relier(admin), autre = await relier(admin, 'w2'), b = await relier(admin)
    expect(await porteurDuJeton(admin, `Bearer ${a.jetons.access_token}`, T0 + 2000)).toBeNull()
    expect(await porteurDuJeton(admin, `Bearer ${autre.jetons.access_token}`, T0 + 2000)).not.toBeNull()
    expect(await porteurDuJeton(admin, `Bearer ${b.jetons.access_token}`, T0 + 2000)).not.toBeNull()
    expect(await listerConnexions(admin, 'w1')).toHaveLength(1)
  })
  it('renouvelle, tolère une réponse perdue, puis refuse l’ancien jeton', async () => {
    const { admin, jetons } = await relier()
    const deux = await renouveler(admin, { jeton: jetons.refresh_token, clientId: 'client' }, T0 + 10_000)
    expect(deux).not.toBeNull()
    expect(await porteurDuJeton(admin, `Bearer ${jetons.access_token}`, T0 + 11_000)).toBeNull()
    expect(await renouveler(admin, { jeton: jetons.refresh_token, clientId: 'client' }, T0 + 20_000)).not.toBeNull()
    expect(await renouveler(admin, { jeton: jetons.refresh_token, clientId: 'client' }, T0 + 20_001 + TOLERANCE_RENOUVELLEMENT_MS)).toBeNull()
  })
  it('refuse de renouveler pour un autre client, après une longue inactivité, ou une fois coupé', async () => {
    const { admin, jetons } = await relier()
    const j = jetons.refresh_token
    expect(await renouveler(admin, { jeton: 'wbr_non', clientId: 'client' }, T0)).toBeNull()
    expect(await renouveler(admin, { jeton: j, clientId: 'autre' }, T0)).toBeNull()
    await porteurDuJeton(admin, `Bearer ${jetons.access_token}`, T0 + 2000)
    expect(await renouveler(admin, { jeton: j, clientId: 'client' }, T0 + INACTIVITE_MAX_MS + 5000)).toBeNull()
    const [c] = await listerConnexions(admin, 'w1')
    await couperConnexion(admin, 'w2', c.id)
    expect(await listerConnexions(admin, 'w1')).toHaveLength(1)
    await couperConnexion(admin, 'w1', c.id)
    expect(await listerConnexions(admin, 'w1')).toHaveLength(0)
    expect(await renouveler(admin, { jeton: j, clientId: 'client' }, T0)).toBeNull()
    expect(await porteurDuJeton(admin, `Bearer ${jetons.access_token}`, T0 + 2000)).toBeNull()
  })
  it('une panne de base remonte, elle ne passe jamais pour un refus ni pour un accès', async () => {
    const admin = fauxAdmin({}, ['connexions_ia'])
    const jeton = `Bearer wba_${'x'.repeat(43)}`
    await expect(porteurDuJeton(admin, jeton)).rejects.toBeTruthy()
    await expect(echangerCode(admin, echange('c'))).rejects.toBeTruthy()
    await expect(renouveler(admin, { jeton: 'x', clientId: 'c' })).rejects.toBeTruthy()
    await expect(creerCode(admin, { washerId: 'w', userId: 'u', demande, peutModifier: true })).rejects.toBeTruthy()
    await expect(listerConnexions(admin, 'w')).rejects.toBeTruthy()
    await expect(couperConnexion(admin, 'w', 'i')).rejects.toBeTruthy()
  })
})
