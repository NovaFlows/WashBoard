import { NextRequest, NextResponse } from 'next/server'
import { errorResponse } from '@/lib/apiError'
import { requireManager } from '@/lib/requireManager'
import { estUuid } from '@/lib/membresRegles'
import { laveursOccupes, COLONNES_PLAGE_RDV, type RdvPlage } from '@/lib/occupationLaveur'
import { synchroniserAttribution } from '@/lib/agendaEmploye'

// Attribution d'un rendez-vous à un employé (offre Business, tranche 2 du multi-laveurs). Réservé au manager.
// Le rendez-vous ET l'employé sont relus filtrés sur le washer_id du manager connecté : on ne peut ni attribuer
// le rendez-vous d'une autre entreprise, ni à l'employé d'une autre entreprise.

type Ctx = { params: Promise<{ id: string }> }
const COLONNE_ABSENTE = '42703'

export async function GET(_request: NextRequest, { params }: Ctx) {
  const garde = await requireManager()
  if (!garde.ok) return garde.response
  const { admin, washerId } = garde.ctx
  const { id } = await params
  if (!estUuid(id)) return NextResponse.json({ error: 'Rendez-vous introuvable' }, { status: 404 })

  const { data, error } = await admin
    .from('bookings').select(`assigned_member_id, ${COLONNES_PLAGE_RDV}`).eq('id', id).eq('washer_id', washerId).maybeSingle()
  // Colonne pas encore créée (SQL de la tranche 2) : rien n'est attribué, l'écran reste utilisable.
  if (error && error.code === COLONNE_ABSENTE) return NextResponse.json({ membreId: null, occupes: {}, pret: false })
  if (error) return errorResponse('bookings.assignation.lecture', error, { washerId, id })
  if (!data) return NextResponse.json({ error: 'Rendez-vous introuvable' }, { status: 404 })
  const rdv = data as unknown as RdvPlage & { assigned_member_id: string | null }

  // Laveurs déjà pris sur ce créneau (fin de leur autre rendez-vous), pour les griser dans la liste.
  const { occupes, erreur } = await laveursOccupes(admin, washerId, id, rdv)
  if (erreur) return errorResponse('bookings.assignation.occupation', erreur, { washerId, id })
  return NextResponse.json({
    membreId: rdv.assigned_member_id ?? null,
    occupes: Object.fromEntries([...occupes].map(([membre, fin]) => [membre, new Date(fin).toISOString()])),
    pret: true,
  })
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const garde = await requireManager()
  if (!garde.ok) return garde.response
  const { admin, washerId } = garde.ctx
  const { id } = await params
  if (!estUuid(id)) return NextResponse.json({ error: 'Rendez-vous introuvable' }, { status: 404 })

  const corps = await request.json().catch(() => null) as { membreId?: unknown } | null
  const membreId = corps?.membreId
  if (membreId !== null && !estUuid(membreId)) {
    return NextResponse.json({ error: 'Laveur invalide' }, { status: 400 })
  }

  const { data: rdv, error: errRdv } = await admin
    .from('bookings').select(COLONNES_PLAGE_RDV).eq('id', id).eq('washer_id', washerId).maybeSingle()
  if (errRdv) return errorResponse('bookings.assignation.rdv', errRdv, { washerId, id })
  if (!rdv) return NextResponse.json({ error: 'Rendez-vous introuvable' }, { status: 404 })

  if (membreId !== null) {
    const { data: membre, error: errMembre } = await admin
      .from('washer_members').select('id, active').eq('id', membreId).eq('washer_id', washerId).maybeSingle()
    if (errMembre) return errorResponse('bookings.assignation.membre', errMembre, { washerId, id })
    if (!membre || !(membre as { active: boolean }).active) return NextResponse.json({ error: 'Laveur introuvable' }, { status: 404 })

    // Un laveur ne fait pas deux rendez-vous en même temps : refus si un autre de ses rendez-vous chevauche celui-ci.
    const { occupes, erreur } = await laveursOccupes(admin, washerId, id, rdv as unknown as RdvPlage)
    if (erreur) return errorResponse('bookings.assignation.occupation', erreur, { washerId, id })
    if (occupes.has(membreId)) {
      return NextResponse.json({ error: 'Ce laveur est déjà occupé sur ce créneau.' }, { status: 409 })
    }
  }

  // Laveur précédent, pour retirer son événement Google si le rendez-vous change de mains.
  const { data: avant } = await admin
    .from('bookings').select('assigned_member_id').eq('id', id).eq('washer_id', washerId).maybeSingle()
  const ancienMembreId = (avant as { assigned_member_id?: string | null } | null)?.assigned_member_id ?? null

  const { error } = await admin
    .from('bookings').update({ assigned_member_id: membreId }).eq('id', id).eq('washer_id', washerId)
  if (error && error.code === COLONNE_ABSENTE) {
    return NextResponse.json({ error: 'L’attribution des rendez-vous n’est pas encore activée sur WashBoard. Réessayez plus tard.' }, { status: 503 })
  }
  if (error) return errorResponse('bookings.assignation.ecriture', error, { washerId, id })
  // Google Agenda de l'employé (jamais bloquant : une panne Google ne défait pas l'attribution).
  await synchroniserAttribution(admin, washerId, id, ancienMembreId, membreId)
  return NextResponse.json({ ok: true })
}
