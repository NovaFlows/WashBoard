import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { SignalVisite } from '@/components/dashboard/VisiteContext'
import HorairesV2 from '@/components/dashboard/HorairesV2'
import { washerDuUtilisateur } from '@/lib/washerCourant'
import { capaciteEquipe } from '@/lib/capaciteEquipe'
import { createAdminClient } from '@/lib/supabase/admin'
import { logger } from '@/lib/logger'
import type { Availability, Unavailability } from '@/types'
import { ReglagesCentreAutoSchema } from '@/lib/centreAutoSchema'
import { centresDeReglages } from '@/lib/centreAuto'

// Refonte 2026 — « Horaires » : les plages d'ouverture de la semaine (ce que le
// client final voit sur la page de réservation, `StepSlot`) et les congés.
//
// L'adresse est sous `/dashboard/parametres/` pour que « Plus » reste allumé dans
// la barre du bas (BarreBasV2 : `startsWith('/dashboard/parametres')`) — c'est un
// écran de « Plus », comme `parametres/prestations`.
//
// Lecture seule ici : les écritures passent par `/api/availabilities` et
// `/api/unavailabilities` depuis le navigateur. Mêmes requêtes que
// `/dashboard/admin` (`admin/page.tsx`).
export default async function HorairesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const washer = await washerDuUtilisateur(supabase, user.id, 'horaires')

  const [
    { data: availabilities, error: errDispos },
    { data: unavailabilities, error: errConges },
  ] = await Promise.all([
    supabase.from('availabilities').select('*').eq('washer_id', washer.id).order('day_of_week'),
    supabase.from('unavailabilities').select('*').eq('washer_id', washer.id).order('start_date'),
  ])

  // Une lecture en échec ne doit surtout pas se lire « aucun horaire » : l'écran
  // propose alors, à un compte vide, de choisir « Lun–Ven 8h–18h » — un laveur
  // déjà configuré écraserait donc sa semaine, ou en ferait des doublons. Et des
  // congés qui « disparaissent » de l'écran sont des créneaux qu'il croirait
  // rouverts. Les deux lectures sont signalées à l'écran (`lectureIncomplete`).
  for (const [table, erreur] of [['availabilities', errDispos], ['unavailabilities', errConges]] as const) {
    if (erreur) logger.error('horaires.read_failed', { washerId: washer.id, table }, erreur)
  }

  // Horaires propres à un centre : seulement à partir de deux centres, et seulement ceux qui ont un
  // identifiant (posé à l'enregistrement des réglages ; un centre plus ancien en reçoit un au prochain).
  const reglagesCentre = ReglagesCentreAutoSchema.safeParse(washer.centre_auto)
  const centres = reglagesCentre.success && reglagesCentre.data.actif && reglagesCentre.data.lieux !== 'domicile'
    ? centresDeReglages(reglagesCentre.data)
    : []
  const centresAvecId = centres.length > 1
    ? centres.flatMap(c => (c.id ? [{ id: c.id, nom: c.nom, adresse: c.adresse }] : []))
    : []

  return (
    <>
      <SignalVisite avancement={{ availabilitiesCount: availabilities?.length ?? 0 }} />
      <HorairesV2
        availabilities={(availabilities ?? []) as Availability[]}
        centres={centresAvecId}
        unavailabilities={(unavailabilities ?? []) as Unavailability[]}
        teamSize={await capaciteEquipe(createAdminClient(), washer)}
        jourMemeAutorise={!!washer.reservation_jour_meme}
        adresseDepart={!!washer.base_address?.trim()}
        lectureIncomplete={!!errDispos || !!errConges}
        // Liste « Plus », pour la colonne de gauche sur grand écran : `nom`/`slug`/`plan`/
        // `grandfathered`/`brandColor` viennent du `select('*')` déjà fait par
        // `washerDuUtilisateur` ci-dessus ; `resumeHoraires` est recalculé dans HorairesV2.tsx
        // lui-même, depuis les horaires affichés (voir son en-tête) — aucune requête de plus.
        liste={{
          nom: washer.name,
          slug: washer.slug,
          brandColor: washer.brand_color,
          plan: washer.plan,
          grandfathered: washer.grandfathered,
        }}
      />
    </>
  )
}
