import MesOutilsV2 from '@/components/dashboard/outils/MesOutilsV2'
import { listerConnexions } from '@/lib/ia/connexions'
import { adresseMcp } from '@/lib/ia/regles'
import { lireLiaison } from '@/lib/liaisonServeur'
import { etatConversions } from '@/lib/metaConversions'
import { laveurDesOutils } from '@/lib/outilsAcces'
import { createAdminClient } from '@/lib/supabase/admin'

// « Mes outils » (lib/mesOutils.ts). Le jeton Google ne quitte pas le serveur : l'écran sait seulement s'il existe.
export default async function OutilsPage() {
  const { washer, liste } = await laveurDesOutils()
  const admin = createAdminClient()
  const [liaison, connexions, conversions] = await Promise.all([
    lireLiaison(admin, washer.id), listerConnexions(admin, washer.id), washer.meta_pixel_id ? etatConversions(admin, washer.id) : null,
  ])
  return <MesOutilsV2 slug={washer.slug} liste={liste} etat={{
    googleAgenda: !!washer.google_refresh_token, pixel: washer.meta_pixel_id ?? null, conversions, connexions, adresseMcp: adresseMcp(),
    adresseAlerte: liaison?.adresse_alerte ?? null, reception: !!liaison?.reception, derniereDemande: liaison?.derniere_demande ?? null,
  }} />
}
