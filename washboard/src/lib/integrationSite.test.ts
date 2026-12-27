import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Service, ServiceCategory } from '@/types'
import { formulairePrerempli, signalerReservation, trouverPrestation } from './integrationSite'

const service = (s: Partial<Service>) => ({ id: 'x', name: 'X', price: 50, category_id: null, vehicle_types: ['citadine', 'SUV'], addons: [], ...s }) as unknown as Service
const canape = service({ id: 'id-canape', name: 'Nettoyage Canapé 3 places', price: 89, category_id: 'textile', vehicle_types: ['t1'] })
const auto = service({ id: 'id-auto', name: 'Lavage extérieur' })
const categories = [{ id: 'textile', name: 'Textile', types: [{ id: 't1', name: 'Canapé' }] }] as unknown as ServiceCategory[]

describe('trouverPrestation', () => {
  it('trouve par identifiant, puis par nom sans accents ni majuscules', () => {
    expect(trouverPrestation([auto, canape], 'id-canape')).toBe(canape)
    expect(trouverPrestation([auto, canape], 'nettoyage-canape-3-places')).toBe(canape)
    expect(trouverPrestation([auto, canape], 'LAVAGE EXTÉRIEUR')).toBe(auto)
  })
  it('ne choisit rien quand la demande est vide ou inconnue', () => {
    for (const v of [null, undefined, '', '---', 'polissage']) expect(trouverPrestation([auto, canape], v)).toBeUndefined()
  })
})

describe('formulairePrerempli', () => {
  it('coche la prestation, le client choisit encore son type', () => {
    expect(formulairePrerempli(auto, categories)).toEqual({ service_id: 'id-auto' })
    expect(formulairePrerempli(undefined, categories)).toEqual({})
  })
  it('choisit d’office le seul type possible, avec son prix et son nom', () => {
    expect(formulairePrerempli(canape, categories)).toMatchObject({ service_id: 'id-canape', vehicle_type: 't1', vehicle_count: 1, booked_price: 89, vehicles_detail: [{ label: 'Canapé', unit_price: 89 }] })
    expect(formulairePrerempli(service({ vehicle_types: ['citadine'] }), []).vehicles_detail?.[0].label).not.toBe('citadine')
    expect(formulairePrerempli(service({ vehicle_types: ['inconnu'] }), []).vehicles_detail?.[0].label).toBe('inconnu')
  })
})

describe('signalerReservation', () => {
  afterEach(() => vi.unstubAllGlobals())
  const r = { id: 'b1', prestation: 'Lavage extérieur', debut: '2027-01-05T09:00:00Z', montant: 50 }
  it('prévient le site qui affiche la page, et lui seul', () => {
    signalerReservation(r)
    const postMessage = vi.fn()
    vi.stubGlobal('window', { parent: { postMessage } })
    signalerReservation(r)
    expect(postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'washboard:reservation', reservation: r }, '*')
  })
  it('ne fait rien hors d’un cadre', () => {
    const postMessage = vi.fn()
    const seule = { postMessage } as { postMessage: typeof postMessage; parent?: unknown }
    seule.parent = seule
    vi.stubGlobal('window', seule)
    signalerReservation(r)
    expect(postMessage).not.toHaveBeenCalled()
  })
})
