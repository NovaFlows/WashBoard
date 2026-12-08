import { NextRequest, NextResponse } from 'next/server'
import { errorResponse } from '@/lib/apiError'
import { requireManager } from '@/lib/requireManager'
import { estUuid } from '@/lib/membresRegles'
import { laveursOccupes, COLONNES_PLAGE_RDV, type RdvPlage } from '@/lib/occupationLaveur'
import { synchroniserAttribution } from '@/lib/agendaEmploye'

// Intervertir deux laveurs : Ryan fait le rendez-vous A et Yanis le rendez-vous B (à la même heure, par exemple) ;
// le manager veut que Yanis fasse A et Ryan B. Un seul geste, plutôt que deux attributions qui se refuseraient
// mutuellement (« déjà occupé »). Réservé au manager ; les deux rendez-vous sont relus filtrés sur son entreprise.

type Ctx = { params: Promise<{ id: string }> }
const COLONNE_ABSENTE = '42703'

type Ligne = RdvPlage & { id: string; assigned_member_id: string | null; status: string }

export async function POST(request: NextRequest, { params }: Ctx) {
  const garde = await requireManager()
  if (!garde.ok) return garde.response
  const { admin, washerId } = garde.ctx
  const { id } = await params
  if (!estUuid(id)) return NextResponse.json({ error: 'Rendez-vous introuvable' }, { status: 404 })

  const corps = await request.json().catch(() => null) as { avecId?: unknown } | null
  const avecId = corps?.avecId
  if (!estUuid(avecId) || avecId === id) return NextResponse.json({ error: 'Rendez-vous invalide' }, { status: 400 })

  const { data, error } = await admin
    .from('bookings')
    .select(`assigned_member_id, status, ${COLONNES_PLAGE_RDV}`)
    .eq('washer_id', washerId)
    .in('id', [id, avecId])
  if (error && error.code === COLONNE_ABSENTE) {
    return NextResponse.json({ error: 'L’attribution des rendez-vous n’est pas encore activée sur WashBoard. Réessayez plus tard.' }, { status: 503 })
  }
  if (error) return errorResponse('bookings.intervertir.lecture', error, { washerId, id })
  const lignes = (data ?? []) as unknown as Ligne[]
  const a = lignes.find(l => l.id === id)
  const b = lignes.find(l => l.id === avecId)
  if (!a || !b) return NextResponse.json({ error: 'Rendez-vous introuvable' }, { status: 404 })

  if (!a.assigned_member_id || !b.assigned_member_id || a.assigned_member_id === b.assigned_member_id) {
    return NextResponse.json({ error: 'Les deux rendez-vous doivent être attribués à deux laveurs différents.' }, { status: 409 })
  }
  if (['cancelled', 'done'].includes(a.status) || ['cancelled', 'done'].includes(b.status)) {
    return NextResponse.json({ error: 'Un rendez-vous annulé ou terminé ne peut plus changer de laveur.' }, { status: 409 })
  }
  const membreA = a.assigned_member_id
  const membreB = b.assigned_member_id

  // Chacun doit être libre sur le créneau de l'autre, hors ces deux rendez-vous qui changent de mains.
  const surA = await laveursOccupes(admin, washerId, a.id, a, [b.id])
  if (surA.erreur) return errorResponse('bookings.intervertir.occupation', surA.erreur, { washerId, id })
  const surB = await laveursOccupes(admin, washerId, b.id, b, [a.id])
  if (surB.erreur) return errorResponse('bookings.intervertir.occupation', surB.erreur, { washerId, id })
  if (surA.occupes.has(membreB) || surB.occupes.has(membreA)) {
    return NextResponse.json({ error: 'Un des deux laveurs est déjà occupé sur l’autre créneau.' }, { status: 409 })
  }

  const ecrire = (rdvId: string, membreId: string) =>
    admin.from('bookings').update({ assigned_member_id: membreId }).eq('id', rdvId).eq('washer_id', washerId)
  const premiere = await ecrire(a.id, membreB)
  if (premiere.error) return errorResponse('bookings.intervertir.ecriture', premiere.error, { washerId, id })
  const seconde = await ecrire(b.id, membreA)
  if (seconde.error) {
    // Pas d'échange à moitié : on remet le premier rendez-vous comme il était.
    await ecrire(a.id, membreA)
    return errorResponse('bookings.intervertir.ecriture', seconde.error, { washerId, id })
  }

  // Google Agenda des deux laveurs (jamais bloquant).
  await Promise.all([
    synchroniserAttribution(admin, washerId, a.id, membreA, membreB),
    synchroniserAttribution(admin, washerId, b.id, membreB, membreA),
  ])
  return NextResponse.json({ ok: true, rdv: [{ id: a.id, membreId: membreB }, { id: b.id, membreId: membreA }] })
}
