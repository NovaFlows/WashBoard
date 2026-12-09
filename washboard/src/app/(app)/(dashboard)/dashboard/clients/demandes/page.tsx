import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { redirect } from 'next/navigation'
import { DashboardShell } from '@/components/dashboard/DashboardShell'
import DemandesAbandonneesV2, { type DemandeLigne } from '@/components/dashboard/DemandesAbandonneesV2'
import { OffreVerrouilleeV2 } from '@/components/dashboard/OffreVerrouilleeV2'
import { washerDuUtilisateur } from '@/lib/washerCourant'
import { fuseauDuLaveur } from '@/lib/fuseaux'
import { demandesAbandonneesActives, facettesProspects, jourLocal, jourValide, pageProspects, plageDuJour, vueProspects, zoneProspects, ZONE_INCONNUE, type FacettesProspects } from '@/lib/demandesAbandonnees'
import { SITE_URL_FALLBACK } from '@/lib/plan'
import { logger } from '@/lib/logger'

// « Clients › Demandes non terminées » (offre Pro) : les visiteurs de la page de réservation qui ont donné leurs
// coordonnées sans réserver (lib/demandesAbandonnees.ts). L'adresse est sous `/dashboard/clients/` pour que « Clients »
// reste allumé dans la barre du bas.
//
// Une demande apparaît dès que le visiteur a laissé un moyen de le joindre (Alexandre, 2026-12-09 : sans attendre les
// 30 minutes d'inactivité d'avant). S'il réserve ensuite, `api/bookings` la supprime. `demandes_abandonnees` n'est lisible que par le serveur (aucune policy) : le filtre `washer_id`
// est la seule barrière entre laveurs.

export default async function DemandesPage({ searchParams }: { searchParams: Promise<{ vue?: string; page?: string; jour?: string; zone?: string }> }) {
  const { vue: vueBrute, page: pageBrute, jour: jourBrut, zone: zoneBrute } = await searchParams
  const vue = vueProspects(vueBrute)
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const washer = await washerDuUtilisateur(supabase, user.id, 'demandes-abandonnees')

  let demandes: DemandeLigne[] = []
  let comptes = { aRappeler: 0, contactees: 0 }
  let facettes: FacettesProspects = { jours: [], zones: [] }
  // Les filtres (par jour, par zone) ne concernent que la liste « à rappeler ».
  const jour = vue === 'a_rappeler' ? jourValide(jourBrut) : null
  const zone = vue === 'a_rappeler' ? zoneProspects(zoneBrute) : null
  let pagination = { page: 1, pages: 1, debut: 0, fin: 0 }
  const autorise = demandesAbandonneesActives(washer)
  if (autorise) {
    const admin = createAdminClient()
    // Le nombre de chaque liste (deux comptages sans lecture de lignes), puis seulement la page demandée de la liste
    // ouverte : l'écran ne charge jamais plus de PROSPECTS_PAR_PAGE lignes, quel que soit le nombre de prospects.
    const compter = async (statut: 'en_cours' | 'contactee') => {
      const { count } = await admin.from('demandes_abandonnees').select('id', { count: 'exact', head: true }).eq('washer_id', washer.id).eq('statut', statut)
      return count ?? 0
    }
    const [aRappeler, contactees] = await Promise.all([compter('en_cours'), compter('contactee')])
    comptes = { aRappeler, contactees }

    // Les choix de filtre (jours et départements, avec leur nombre) : on lit seulement la date et le département des
    // prospects à rappeler. La colonne `departement` n'existe qu'une fois le SQL passé : sans elle, il n'y a pas de filtre
    // par zone, mais celui par jour marche.
    const fuseau = fuseauDuLaveur(washer)
    let avecLieu = true
    let lues = await admin.from('demandes_abandonnees').select('updated_at, departement').eq('washer_id', washer.id).eq('statut', 'en_cours').limit(1000)
    if (lues.error) {
      avecLieu = false
      lues = await admin.from('demandes_abandonnees').select('updated_at').eq('washer_id', washer.id).eq('statut', 'en_cours').limit(1000) as unknown as typeof lues
    }
    const lignes = ((lues.data ?? []) as unknown as Array<{ updated_at: string; departement?: string | null }>).map(l => ({ maj: l.updated_at, departement: avecLieu ? (l.departement ?? null) : null }))
    const zoneActive = avecLieu ? zone : null
    facettes = facettesProspects(lignes, fuseau, jour, zoneActive)

    // Les mêmes filtres pour le comptage (nombre de pages) et la lecture de la page.
    const plage = jour ? plageDuJour(jour, fuseau) : null
    // Le constructeur de requêtes de Supabase est trop profond pour qu'on le passe à une fonction typée : on ne garde que
    // les méthodes utilisées ici.
    type Requete = PromiseLike<{ data: unknown; count: number | null; error: { message: string } | null }> & {
      eq(c: string, v: string): Requete; gte(c: string, v: string): Requete; lt(c: string, v: string): Requete; is(c: string, v: null): Requete
      order(c: string, o: { ascending: boolean }): Requete; range(a: number, b: number): Requete
    }
    const filtres = (q: Requete): Requete => {
      let r = q
      if (plage) r = r.gte('updated_at', plage.debut).lt('updated_at', plage.fin)
      if (zoneActive) r = zoneActive === ZONE_INCONNUE ? r.is('departement', null) : r.eq('departement', zoneActive)
      return r
    }
    const statut = vue === 'a_rappeler' ? 'en_cours' : 'contactee'
    const total = vue !== 'a_rappeler' ? contactees : !jour && !zoneActive ? aRappeler
      : lignes.filter(l => (!jour || jourLocal(l.maj, fuseau) === jour) && (!zoneActive || (l.departement || ZONE_INCONNUE) === zoneActive)).length
    pagination = pageProspects(pageBrute, total)
    const { data, error } = await filtres((admin
      .from('demandes_abandonnees')
      .select(`id, client_name, client_email, client_phone, scheduled_at, updated_at, statut, ${avecLieu ? 'ville, ' : ''}services(name)`) as unknown as Requete)
      .eq('washer_id', washer.id)
      .eq('statut', statut))
      .order('updated_at', { ascending: false })
      .range(pagination.debut, pagination.fin)
    // Table pas encore créée (SQL à passer) : liste vide, sans casser l'écran.
    if (error) logger.warn('demandes.page.lecture_impossible', { washerId: washer.id }, error)
    demandes = ((data ?? []) as unknown as Array<{
      id: string; client_name: string | null; client_email: string | null; client_phone: string | null
      scheduled_at: string | null; updated_at: string; statut: DemandeLigne['statut']; ville?: string | null
      services: { name: string } | { name: string }[] | null
    }>)
      .map(d => ({
        id: d.id, nom: d.client_name, email: d.client_email, telephone: d.client_phone,
        prestation: (Array.isArray(d.services) ? d.services[0]?.name : d.services?.name) ?? null,
        creneau: d.scheduled_at, maj: d.updated_at, statut: d.statut, ville: d.ville ?? null,
      }))
  }

  return (
    <DashboardShell washerName={washer.name} trialEndsAt={washer.trial_ends_at} subscriptionStatus={washer.subscription_status} plan={washer.plan} grandfathered={washer.grandfathered} subscriptionEndsAt={washer.subscription_ends_at ?? null} createdAt={washer.created_at} slug={washer.slug} abonnementStripe={!!washer.stripe_subscription_id} cancelsAt={washer.cancels_at ?? null}>
      {autorise ? (
        <DemandesAbandonneesV2
          key={`${vue}-${pagination.page}-${jour}-${zone}`}
          jour={jour}
          zone={zone}
          jours={facettes.jours}
          zones={facettes.zones}
          vue={vue}
          page={pagination.page}
          pages={pagination.pages}
          comptes={comptes}
          nomLaveur={washer.name}
          demandes={demandes}
          fuseau={fuseauDuLaveur(washer)}
          modeleMessage={(washer.prospect_message as string | null | undefined) ?? null}
          lienReservation={`${SITE_URL_FALLBACK}/book/${washer.slug}`}
        />
      ) : (
        <OffreVerrouilleeV2
          feature="demandes_abandonnees"
          titre="Prospects"
          description="Retrouvez les visiteurs qui ont donné leurs coordonnées sans réserver, et rappelez-les en un geste."
          rassurance="Rien n'est enregistré tant que vous n'avez pas l'offre."
        />
      )}
    </DashboardShell>
  )
}
