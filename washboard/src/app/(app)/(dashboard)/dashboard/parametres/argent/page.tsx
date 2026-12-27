import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { washerDuUtilisateur } from '@/lib/washerCourant'
import { logger } from '@/lib/logger'
import { COLONNES_PROMOTION, type Promotion } from '@/lib/promotion'
import { acompteActif } from '@/lib/acompteSchema'
import { fideliteActive } from '@/lib/fideliteSchema'
import PlusArgentBureau from '@/components/dashboard/plus/PlusArgentBureau'

// Onglet « Mon argent » de Plus sur ordinateur (étape 2 de la piste H, 2026-12-27) : une page de
// cartes (Devis et factures, Acompte, Promotions, Fidélité, Créneaux intelligents). Sous
// `/dashboard/parametres/` pour que « Plus » reste allumé. Colonnes ÉNUMÉRÉES, jamais `*`.
const COLONNES =
  'id, name, slug, trial_ends_at, subscription_status, plan, grandfathered, pro_offert_jusqu_au, stripe_subscription_id, cancels_at, created_at, subscription_ends_at, ' +
  'acompte, fidelite, smart_slot_enabled, smart_slot_discount_type, smart_slot_discount_value, brand_color'

export default async function ArgentPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const washer = await washerDuUtilisateur(supabase, user.id, 'argent', COLONNES)
  const fiche = washer as typeof washer & { acompte?: unknown; fidelite?: unknown }

  const { data: promotions, error } = await supabase
    .from('promotions')
    .select(COLONNES_PROMOTION)
    .eq('washer_id', washer.id)
    .order('debut', { ascending: false })
  if (error) logger.warn('argent.promotions.fetch_failed', { washerId: washer.id }, error)

  const acompte = acompteActif(fiche.acompte)
  const fidelite = fideliteActive(fiche.fidelite)

  return (
    <PlusArgentBureau
      liste={{ nom: washer.name, slug: washer.slug, brandColor: washer.brand_color, plan: washer.plan, grandfathered: washer.grandfathered }}
      acompte={acompte ? { type: acompte.type, valeur: acompte.valeur } : null}
      fidelite={fidelite ? { tampons: fidelite.tampons, recompense: fidelite.recompense, valeur: fidelite.valeur, offre_options: fidelite.offre_options, offre_deplacement: fidelite.offre_deplacement } : null}
      promotions={error ? undefined : ((promotions ?? []) as unknown as Promotion[]).map(p => ({ id: p.id, nom: p.nom, type_remise: p.type_remise, valeur: p.valeur, debut: p.debut, fin: p.fin }))}
      creneaux={washer.smart_slot_enabled ? { type: washer.smart_slot_discount_type, valeur: washer.smart_slot_discount_value } : null}
    />
  )
}
