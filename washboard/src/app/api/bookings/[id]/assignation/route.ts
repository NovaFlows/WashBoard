import { NextRequest, NextResponse } from 'next/server'
import { errorResponse } from '@/lib/apiError'
import { requireManager } from '@/lib/requireManager'
import { estUuid } from '@/lib/membresRegles'
import { laveursOccupes, seChevauchent, COLONNES_PLAGE_RDV, type RdvPlage } from '@/lib/occupationLaveur'
import { jourParisDe } from '@/lib/chiffresPeriode'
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
  if (error && error.code === COLONNE_ABSENTE) return NextResponse.json({ membreId: null, occupes: {}, echanges: [], pret: false })
  if (error) return errorResponse('bookings.assignation.lecture', error, { washerId, id })
  if (!data) return NextResponse.json({ error: 'Rendez-vous introuvable' }, { status: 404 })
  const rdv = data as unknown as RdvPlage & { assigned_member_id: string | null }

  // Laveurs déjà pris sur ce créneau (fin de leur autre rendez-vous), pour les griser dans la liste.
  const { occupes, erreur } = await laveursOccupes(admin, washerId, id, rdv)
  if (erreur) return errorResponse('bookings.assignation.occupation', erreur, { washerId, id })

  // Échanges possibles : les autres rendez-vous du même jour confiés à un AUTRE laveur (ceux qui se chevauchent
  // d'abord, c'est le cas typique : deux laveurs à la même heure qu'on veut intervertir). Seulement si ce
  // rendez-vous est lui-même attribué : sans laveur, il n'y a rien à échanger, on attribue.
  const echanges: Array<{ id: string; membreId: string; client: string; heure: string; simultane: boolean }> = []
  if (rdv.assigned_member_id) {
    const debut = new Date(rdv.scheduled_at).getTime()
    const { data: autres, error: errAutres } = await admin
      .from('bookings')
      .select(`assigned_member_id, client_name, status, ${COLONNES_PLAGE_RDV}`)
      .eq('washer_id', washerId)
      .not('assigned_member_id', 'is', null)
      .neq('assigned_member_id', rdv.assigned_member_id)
      .neq('id', id)
      .in('status', ['pending', 'confirmed'])
      .gte('scheduled_at', new Date(debut - 24 * 3600_000).toISOString())
      .lt('scheduled_at', new Date(debut + 24 * 3600_000).toISOString())
      .order('scheduled_at')
      .limit(100)
    // Lecture facultative : sans elle, l'attribution reste utilisable, seule la ligne « Intervertir » manque.
    if (!errAutres) {
      const jour = jourParisDe(rdv.scheduled_at)
      for (const a of (autres ?? []) as unknown as Array<RdvPlage & { id: string; assigned_member_id: string; client_name: string }>) {
        if (jourParisDe(a.scheduled_at) !== jour) continue
        echanges.push({ id: a.id, membreId: a.assigned_member_id, client: a.client_name, heure: a.scheduled_at, simultane: seChevauchent(rdv, a) })
      }
      echanges.sort((x, y) => Number(y.simultane) - Number(x.simultane) || x.heure.localeCompare(y.heure))
    }
  }
  return NextResponse.json({
    membreId: rdv.assigned_member_id ?? null,
    occupes: Object.fromEntries([...occupes].map(([membre, fin]) => [membre, new Date(fin).toISOString()])),
    echanges: echanges.slice(0, 8),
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
