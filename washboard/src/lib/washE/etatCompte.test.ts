import { describe, it, expect } from 'vitest'
import { chargerEtatCompte, LIENS_ETAT_COMPTE } from './etatCompte'
import { nettoyerLiens } from './consignes'

const base = (erreur: unknown = null) => {
  const filtres: unknown[] = []
  const admin = { from: () => ({ select: () => ({ eq: (c: string, v: unknown) => { filtres.push([c, v]); return { limit: async () => ({ data: erreur ? null : [{ id: 'x' }], error: erreur }) } } }) }) }
  return { admin: admin as never, filtres }
}
const complet = {
  id: 'w-1', base_address: '1 rue du Test', phone: '0600000000', logo_url: 'https://exemple.fr/logo.png', google_refresh_token: 'jeton-secret', review_enabled: true,
  followup_enabled: true, zone_config: { enabled: true }, smart_slot_enabled: true, welcome_message: 'Bienvenue',
}

describe('chargerEtatCompte', () => {
  it('compte complet : rien à réclamer, et aucune valeur ne sort', async () => {
    const { admin, filtres } = base()
    const t = await chargerEtatCompte(admin, complet)
    expect(t).toContain('Configuration à 100 %')
    expect(t).not.toContain('qui manque')
    for (const secret of ['rue du Test', '0600000000', 'jeton-secret', 'logo.png']) expect(t).not.toContain(secret)
    expect(filtres).toEqual([['washer_id', 'w-1'], ['washer_id', 'w-1']])
  })
  it('sépare ce qui manque vraiment de ce qui est facultatif', async () => {
    const t = await chargerEtatCompte(base().admin, { ...complet, logo_url: null, smart_slot_enabled: false })
    expect(t).toMatch(/Essentiel qui manque :\n- \[Votre logo\]/)
    expect(t).toMatch(/Facultatif, pas activé :\n- \[Les créneaux intelligents\]/)
  })
  it('lecture en échec : erreur, jamais « pas de prestations »', async () => {
    await expect(chargerEtatCompte(base({ message: 'panne' }).admin, complet)).rejects.toThrow()
  })
  it('ses liens passent le filtre des réponses', () => {
    for (const l of LIENS_ETAT_COMPTE) expect(nettoyerLiens(`[x](${l})`)).toBe(`[x](${l})`)
  })
})
