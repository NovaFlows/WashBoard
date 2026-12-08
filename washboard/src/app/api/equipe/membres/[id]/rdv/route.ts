import { NextRequest, NextResponse } from 'next/server'
import { errorResponse } from '@/lib/apiError'
import { requireManager } from '@/lib/requireManager'
import { estUuid } from '@/lib/membres'

// Les rendez-vous à venir encore attribués à un laveur : l'écran « Mes laveurs » les liste avant de désactiver ou de
// supprimer ce laveur, pour que le manager sache ce qu'il doit réattribuer. Réservé au manager, filtré sur son entreprise.

type Ctx = { params: Promise<{ id: string }> }

export async function GET(_request: NextRequest, { params }: Ctx) {
  const garde = await requireManager({ exigerOffre: false })
  if (!garde.ok) return garde.response
  const { admin, washerId } = garde.ctx
  const { id } = await params
  if (!estUuid(id)) return NextResponse.json({ error: 'Laveur introuvable' }, { status: 404 })

  const { data, error } = await admin
    .from('bookings')
    .select('id, scheduled_at, client_name, services(name)')
    .eq('washer_id', washerId)
    .eq('assigned_member_id', id)
    .not('status', 'in', '(cancelled,done)')
    .gte('scheduled_at', new Date().toISOString())
    .order('scheduled_at')
    .limit(100)
  // Colonne d'attribution pas encore créée : rien n'est attribué.
  if (error && error.code === '42703') return NextResponse.json({ rdv: [] })
  if (error) return errorResponse('equipe.membres.rdv_liste', error, { washerId, id })

  const rdv = ((data ?? []) as unknown as Array<{ id: string; scheduled_at: string; client_name: string; services: { name: string } | { name: string }[] | null }>)
    .map(r => ({
      id: r.id,
      scheduled_at: r.scheduled_at,
      client: r.client_name,
      prestation: (Array.isArray(r.services) ? r.services[0]?.name : r.services?.name) ?? null,
    }))
  return NextResponse.json({ rdv })
}
