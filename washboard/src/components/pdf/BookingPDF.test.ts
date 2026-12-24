import { describe, it, expect } from 'vitest'
import { renderToBuffer } from '@react-pdf/renderer'
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { writeFileSync } from 'node:fs'
import BookingPDF from './BookingPDF'

// Le PDF part chez le client : chaque cas est vraiment rendu, et ses textes sont relus dans l'arbre du document.
// Pour regarder le résultat : `WB_PDF_OUT=/un/dossier npx vitest run BookingPDF`.

type Props = Parameters<typeof BookingPDF>[0]
type Rdv = Props['booking']

const base: Rdv = {
  id: '7f3a91c2-1b2c-4d5e-8f90-123456789abc', client_name: 'Camille Martin', client_email: 'camille@exemple.fr', client_phone: '06 12 34 56 78',
  address: '12 rue des Lilas, 91000 Évry', scheduled_at: '2026-12-29T13:30:00Z', status: 'confirmed',
  is_smart_slot: false, smart_discount: 0, booked_price: 90, vehicle_count: 1,
  is_professional: false, company_name: null, siret: null, billing_address: null,
  services: { name: 'Lavage complet' }, washers: { name: 'Éclat Mobile', phone: '06 98 76 54 32' },
  vehicles_detail: [{ type: 'berline', count: 1, unit_price: 90 }], selected_addons: [],
}

function textes(noeud: ReactNode): string[] {
  if (noeud == null || typeof noeud === 'boolean') return []
  if (Array.isArray(noeud)) return noeud.flatMap(textes)
  if (!isValidElement(noeud)) return [String(noeud)]
  const e = noeud as ReactElement<{ children?: ReactNode }>
  if (typeof e.type === 'function') return textes((e.type as (p: unknown) => ReactNode)(e.props))
  return textes(e.props.children)
}

async function lire(nom: string, rdv: Partial<Rdv> = {}, autres: Partial<Props> = {}): Promise<string> {
  const props = { ...autres, booking: { ...base, ...rdv } }
  const pdf = await renderToBuffer(createElement(BookingPDF, props) as never)
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
  // Archivo est bien embarquée : sinon le document est retombé sur Helvetica.
  expect(pdf.toString('latin1')).toContain('Archivo')
  if (process.env.WB_PDF_OUT) writeFileSync(`${process.env.WB_PDF_OUT}/${nom}.pdf`, pdf)
  return textes(BookingPDF(props)).join('\n').replace(/\u00a0/g, ' ')
}

describe('BookingPDF', () => {
  it('rendez-vous confirmé : quand, où, total', async () => {
    const t = await lire('confirme')
    for (const attendu of ['Rendez-vous confirmé', '14:30', 'Mardi 29 décembre 2026', '12 rue des Lilas\n91000 Évry', 'Total à régler sur place', '90 €', 'n’est pas une facture']) expect(t).toContain(attendu)
    expect(t).not.toMatch(/TTC|reçu|justificatif/i)
  })

  it('l’heure est celle du laveur, pas celle de Paris', async () => {
    const t = await lire('tahiti', { scheduled_at: '2026-12-30T01:30:00Z' }, { fuseau: 'Pacific/Tahiti' })
    expect(t).toContain('15:30')
    expect(t).toContain('Mardi 29 décembre 2026')
  })

  it('options, déplacement et remises retombent sur le total', async () => {
    const t = await lire('options', {
      booked_price: 125, travel_fee: 15, is_smart_slot: true, smart_discount: 10, remise_laveur: 5,
      selected_addons: [{ id: 'a', label: 'Shampoing sièges', price: 25, category: 'x' }],
    })
    for (const attendu of ['90 €', 'Option : Shampoing sièges', '25 €', 'Frais de déplacement', '15 €', '−10 €', '−5 €', '115 €']) expect(t).toContain(attendu)
  })

  it('acompte réglé : seul le reste est à régler sur place', async () => {
    const t = await lire('acompte', { acompte_montant: 30, acompte_statut: 'recu' })
    for (const attendu of ['Acompte réglé', '−30 €', 'Reste à régler sur place', '60 €']) expect(t).toContain(attendu)
    expect(t).not.toContain('Total à régler sur place')
  })

  it('demande en attente, acompte non versé : rien n’est annoncé comme confirmé ni réglé', async () => {
    const t = await lire('attente', { status: 'pending', acompte_montant: 30, acompte_statut: 'en_attente' })
    expect(t).toContain('Demande de rendez-vous')
    expect(t).toContain('Acompte de 30 € en attente de règlement')
    expect(t).not.toMatch(/confirmé\n|Acompte réglé/)
  })

  it('rendez-vous annulé : aucune somme à régler', async () => {
    const t = await lire('annule', { status: 'cancelled', acompte_montant: 30, acompte_statut: 'recu' })
    expect(t).toContain('Rendez-vous annulé')
    expect(t).not.toContain('à régler')
  })

  it('client pro, plusieurs véhicules, centre auto', async () => {
    const t = await lire('pro', {
      is_professional: true, company_name: 'Transports Dupont', siret: '123 456 789 00012', billing_address: '4 avenue Foch, 75011 Paris',
      lieu: 'centre', booked_price: 230, vehicle_count: 3,
      vehicles_detail: [{ type: 'berline', count: 2, unit_price: 70, models: ['Clio', '308'] }, { type: 'vehicule', count: 1, unit_price: 90, models: ['Master'] }],
    })
    for (const attendu of ['Transports Dupont', '123 456 789 00012', '4 avenue Foch', 'Clio · 308 · 2 × 70 €', 'Master', '230 €', 'Centre auto', 'vous attend']) expect(t).toContain(attendu)
    expect(t).not.toContain('— Véhicule')
  })

  it('fiches incomplètes : sans prestation, sans prix, sans téléphone', async () => {
    const t = await lire('incomplet', { services: null, vehicles_detail: null, selected_addons: null, booked_price: null, client_phone: null, washers: null, status: undefined })
    expect(t).toContain('Lavage automobile')
  })
}, 60_000)
