import { NextResponse } from 'next/server'
import { errorResponse } from '@/lib/apiError'
import { requireManager } from '@/lib/requireManager'
import { FRAICHEUR_BANDEAU_MS, type EvenementAvancement } from '@/lib/avancementRdv'

// Les arrivées et fins de lavage récentes de ses laveurs, pour le bandeau du tableau de bord du manager (sur
// ordinateur, où la notification du téléphone n'arrive pas). Réservé au manager, filtré sur son entreprise.
// L'écran l'interroge à intervalle régulier : la réponse est volontairement minuscule.

export const dynamic = 'force-dynamic'

type Ligne = {
  id: string
  client_name: string
  assigned_member_id: string | null
  arrivee_at: string | null
  lavage_termine_at: string | null
  duree_lavage_min: number | null
}

export async function GET() {
  const garde = await requireManager()
  if (!garde.ok) return garde.response
  const { admin, washerId } = garde.ctx

  const depuis = new Date(Date.now() - FRAICHEUR_BANDEAU_MS).toISOString()
  const { data, error } = await admin
    .from('bookings')
    .select('id, client_name, assigned_member_id, arrivee_at, lavage_termine_at, duree_lavage_min')
    .eq('washer_id', washerId)
    .not('assigned_member_id', 'is', null)
    .or(`arrivee_at.gte.${depuis},lavage_termine_at.gte.${depuis}`)
    .limit(100)
  // Colonnes pas encore créées (SQL du suivi d'arrivée) : rien à montrer.
  if (error && error.code === '42703') return NextResponse.json({ evenements: [] })
  if (error) return errorResponse('equipe.avancements.lecture', error, { washerId })

  const lignes = (data ?? []) as Ligne[]
  const ids = [...new Set(lignes.map(l => l.assigned_member_id).filter((x): x is string => !!x))]
  const noms = new Map<string, string>()
  if (ids.length > 0) {
    const { data: membres, error: errMembres } = await admin.from('washer_members').select('id, name').eq('washer_id', washerId).in('id', ids)
    if (errMembres) return errorResponse('equipe.avancements.membres', errMembres, { washerId })
    for (const m of (membres ?? []) as Array<{ id: string; name: string }>) noms.set(m.id, m.name)
  }

  const evenements: EvenementAvancement[] = []
  for (const l of lignes) {
    const laveur = noms.get(l.assigned_member_id as string) ?? ''
    if (l.arrivee_at && l.arrivee_at >= depuis) {
      evenements.push({ cle: `${l.id}:arrive:${l.arrivee_at}`, rdvId: l.id, etape: 'arrive', at: l.arrivee_at, laveur, client: l.client_name, duree: null })
    }
    if (l.lavage_termine_at && l.lavage_termine_at >= depuis) {
      evenements.push({ cle: `${l.id}:termine:${l.lavage_termine_at}`, rdvId: l.id, etape: 'termine', at: l.lavage_termine_at, laveur, client: l.client_name, duree: l.duree_lavage_min })
    }
  }
  evenements.sort((a, b) => b.at.localeCompare(a.at))
  return NextResponse.json({ evenements: evenements.slice(0, 20) })
}
