import { describe, expect, it } from 'vitest'
import { departager, evaluerCode, libelleCode, normaliserCode, promotionEffective } from './codesPromo'
import { CodePromoSaisieSchema } from './codesPromoSchema'

const MAINTENANT = new Date('2026-12-09T12:00:00Z')
const CODE = { type_remise: 'pourcentage' as const, valeur: 10, fin: '2026-12-31T22:59:59Z', service_ids: null, actif: true }
const base = { maintenant: MAINTENANT, serviceId: 's1', prix: 60, dejaUtilise: false }

describe('normaliserCode', () => {
  it('met en majuscules, retire espaces, accents et signes, garde le tiret', () => {
    expect(normaliserCode(' été 10 ')).toBe('ETE10')
    expect(normaliserCode('Été-2026!')).toBe('ETE-2026')
  })
  it('borne la longueur', () => {
    expect(normaliserCode('A'.repeat(80))).toHaveLength(30)
  })
})

describe('evaluerCode', () => {
  it('calcule la remise sur la prestation', () => {
    expect(evaluerCode(CODE, base)).toEqual({ ok: true, remise: 6 })
  })
  it('refuse un code inconnu ou désactivé avec le même message', () => {
    const a = evaluerCode(null, base)
    const b = evaluerCode({ ...CODE, actif: false }, base)
    expect(a).toEqual(b)
    expect(a.ok).toBe(false)
  })
  it('refuse un code expiré', () => {
    expect(evaluerCode({ ...CODE, fin: '2026-12-01T00:00:00Z' }, base)).toMatchObject({ ok: false, raison: 'Ce code a expiré.' })
  })
  it('refuse un code déjà utilisé avec ce numéro', () => {
    expect(evaluerCode(CODE, { ...base, dejaUtilise: true })).toMatchObject({ ok: false })
  })
  it('refuse un code qui ne concerne pas la prestation', () => {
    expect(evaluerCode({ ...CODE, service_ids: ['autre'] }, base)).toMatchObject({ ok: false, raison: 'Ce code ne s’applique pas à cette prestation.' })
  })
  it('une remise en euros ne dépasse jamais le prix', () => {
    expect(evaluerCode({ ...CODE, type_remise: 'montant', valeur: 100 }, base)).toEqual({ ok: true, remise: 60 })
  })
})

describe('departager', () => {
  it('garde la remise la plus avantageuse', () => {
    expect(departager(12, 6)).toBe('promotion')
    expect(departager(6, 12)).toBe('code')
  })
  it('à égalité, la promotion en cours garde la main', () => {
    expect(departager(6, 6)).toBe('promotion')
  })
  it('sans promotion, le code s’applique ; sans rien, aucune remise', () => {
    expect(departager(0, 6)).toBe('code')
    expect(departager(0, 0)).toBe('aucune')
  })
})

describe('CodePromoSaisieSchema et libelleCode', () => {
  const ok = { code: 'kookii 10', type_remise: 'pourcentage', valeur: 10, fin: '2026-12-31T22:59:59Z' }
  it('accepte une saisie correcte et normalise le code', () => {
    const r = CodePromoSaisieSchema.safeParse(ok)
    expect(r.success && r.data.code).toBe('KOOKII10')
  })
  it('refuse un code trop court, une remise nulle ou excessive', () => {
    expect(CodePromoSaisieSchema.safeParse({ ...ok, code: 'a' }).success).toBe(false)
    expect(CodePromoSaisieSchema.safeParse({ ...ok, valeur: 0 }).success).toBe(false)
    expect(CodePromoSaisieSchema.safeParse({ ...ok, valeur: 95 }).success).toBe(false)
    expect(CodePromoSaisieSchema.safeParse({ ...ok, type_remise: 'montant', valeur: 600 }).success).toBe(false)
  })
  it('formate la remise', () => {
    expect(libelleCode({ type_remise: 'pourcentage', valeur: 10 })).toBe('−10 %')
    expect(libelleCode({ type_remise: 'montant', valeur: 7.5 })).toBe('−7,50 €')
  })
})

describe('promotionEffective', () => {
  const promo = { nom: 'Noël', type_remise: 'pourcentage' as const, valeur: 20, fin: '2026-12-31T00:00:00Z', service_ids: null, bandeau_actif: true, bandeau_texte: null, bandeau_couleur: null, bandeau_compteur: false }
  const code = { code: 'KOOKII10', type_remise: 'pourcentage' as const, valeur: 10, service_ids: null }
  it('sans code, rend la promotion', () => {
    expect(promotionEffective(promo, null, 's1', 60)).toBe(promo)
  })
  it('promotion plus avantageuse : elle reste', () => {
    expect(promotionEffective(promo, code, 's1', 60)).toBe(promo)
  })
  it('code plus avantageux : il prend la place, sous son nom', () => {
    const r = promotionEffective({ ...promo, valeur: 5 }, code, 's1', 60)
    expect(r).toMatchObject({ nom: 'KOOKII10', type_remise: 'pourcentage', valeur: 10 })
  })
  it('sans promotion, le code s’applique', () => {
    expect(promotionEffective(null, code, 's1', 60)?.nom).toBe('KOOKII10')
  })
})
