import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { membreDuUtilisateur, estUuid } from '@/lib/membres'
import { aComptesEmployes } from '@/lib/plan'
import { errorResponse } from '@/lib/apiError'
import { notifierLaveur } from '@/lib/push'
import { FUSEAU } from '@/lib/dateUtils'
import { dureeLavageMin, etapeValide, texteNotification } from '@/lib/avancementRdv'

// Un employé (offre Business) indique qu'il est ARRIVÉ chez le client, puis que le lavage est TERMINÉ. Le manager reçoit
// une notification sur ses appareils (et un bandeau dans son tableau de bord), la durée réelle du lavage est gardée.
//
// Le rendez-vous est retrouvé par la SESSION de l'employé : seul un rendez-vous qui lui est attribué, dans son
// entreprise, peut être touché. Aucun identifiant d'entreprise ou de laveur n'est lu dans la requête.

type Ctx = { params: Promise<{ id: string }> }
const COLONNE_ABSENTE = '42703'

type Ligne = {
  id: string
  scheduled_at: string
  client_name: string
  status: string
  arrivee_at: string | null
  lavage_termine_at: string | null
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non connecté' }, { status: 401 })

  const admin = createAdminClient()
  const membre = await membreDuUtilisateur(admin, user.id)
  if (!membre || !membre.active) return NextResponse.json({ error: 'Accès refusé' }, { status: 403 })

  const { id } = await params
  if (!estUuid(id)) return NextResponse.json({ error: 'Rendez-vous introuvable' }, { status: 404 })
  const corps = await request.json().catch(() => null) as { etape?: unknown } | null
  const etape = corps?.etape
  if (!etapeValide(etape)) return NextResponse.json({ error: 'Étape invalide' }, { status: 400 })

  // L'entreprise doit encore avoir le multi-laveurs et un compte actif (même règle que l'espace employé).
  const { data: entreprise } = await admin
    .from('washers').select('plan, grandfathered, subscription_status, trial_ends_at, subscription_ends_at, account_status').eq('id', membre.washer_id).maybeSingle()
  const actif = !!entreprise && (!entreprise.account_status || entreprise.account_status === 'active')
  if (!entreprise || !actif || !aComptesEmployes(entreprise as Parameters<typeof aComptesEmployes>[0])) {
    return NextResponse.json({ error: 'Accès refusé' }, { status: 403 })
  }

  const { data, error } = await admin
    .from('bookings')
    .select('id, scheduled_at, client_name, status, arrivee_at, lavage_termine_at')
    .eq('id', id).eq('washer_id', membre.washer_id).eq('assigned_member_id', membre.id)
    .maybeSingle()
  if (error && error.code === COLONNE_ABSENTE) {
    return NextResponse.json({ error: 'Le suivi d’arrivée n’est pas encore activé sur WashBoard. Réessayez plus tard.' }, { status: 503 })
  }
  if (error) return errorResponse('employe.avancement.lecture', error, { membreId: membre.id, id })
  const rdv = data as Ligne | null
  if (!rdv) return NextResponse.json({ error: 'Rendez-vous introuvable' }, { status: 404 })
  if (rdv.status === 'cancelled') return NextResponse.json({ error: 'Ce rendez-vous est annulé.' }, { status: 409 })

  // Déjà fait (double appui, réseau lent) : on rend l'état actuel sans réécrire ni prévenir une seconde fois le manager.
  if (etape === 'arrive' && rdv.arrivee_at) {
    return NextResponse.json({ ok: true, deja: true, arrivee_at: rdv.arrivee_at, lavage_termine_at: rdv.lavage_termine_at })
  }
  if (etape === 'termine' && rdv.lavage_termine_at) {
    return NextResponse.json({ ok: true, deja: true, arrivee_at: rdv.arrivee_at, lavage_termine_at: rdv.lavage_termine_at })
  }
  if (etape === 'termine' && !rdv.arrivee_at) {
    return NextResponse.json({ error: 'Indiquez d’abord que vous êtes arrivé.' }, { status: 409 })
  }

  const maintenant = new Date().toISOString()
  const duree = etape === 'termine' ? dureeLavageMin(rdv.arrivee_at as string, maintenant) : null
  const champs = etape === 'arrive'
    ? { arrivee_at: maintenant }
    : { lavage_termine_at: maintenant, duree_lavage_min: duree }
  const { error: errEcriture } = await admin
    .from('bookings').update(champs).eq('id', id).eq('washer_id', membre.washer_id).eq('assigned_member_id', membre.id)
  if (errEcriture) return errorResponse('employe.avancement.ecriture', errEcriture, { membreId: membre.id, id })

  // Le manager est prévenu (jamais bloquant : une panne de notification ne défait pas l'avancement).
  const heureRdv = new Date(rdv.scheduled_at).toLocaleTimeString('fr-FR', { timeZone: FUSEAU, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const { title, body } = texteNotification(etape, membre.name, rdv.client_name, heureRdv, duree)
  await notifierLaveur(membre.washer_id, { title, body, url: `/dashboard/calendrier?rdv=${id}`, tag: `avancement-${id}-${etape}` })

  return NextResponse.json({
    ok: true,
    arrivee_at: etape === 'arrive' ? maintenant : rdv.arrivee_at,
    lavage_termine_at: etape === 'termine' ? maintenant : null,
    duree_lavage_min: duree,
  })
}
