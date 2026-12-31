import type { SupabaseClient } from '@supabase/supabase-js'
import { acompteActif } from '@/lib/acompteSchema'
import { conditionsAcompte } from '@/lib/acompte'
import { aujourdhuiParis } from '@/lib/chiffresPeriode'
import { centresDe, identifiantsCentresValides, lieuxPossibles, type CentreAutoPublic } from '@/lib/centreAuto'
import { centreAutoPublic } from '@/lib/centreAutoSchema'
import { fuseauDuLaveur } from '@/lib/fuseaux'
import { plagesPourLieu } from '@/lib/horairesCentre'
import { heureCourte, lireCategories, lirePrestations, sansAccents, type LaveurIA, type Rdv } from '@/lib/ia/socle'
import { SITE_URL_FALLBACK, quotaPrestations } from '@/lib/plan'
import { lireDureesParType, prestationsAffichees, prestationsSelonLeType, sansChoixDeType } from '@/lib/prestation'
import { formatDureeFr, formatPrice, vehicleDuration, vehiclePrice } from '@/lib/pricing'
import type { PalierDeplacement } from '@/lib/profil'
import { COLONNES_PROMOTION, libelleRemise, type Promotion } from '@/lib/promotion'
import { lienReservationPublic } from '@/lib/slug'
import type { ZoneConfig } from '@/types'
import type { Calcul, ReponseApprise } from './regles'

// Ce que le robot sait du laveur : exactement ce que montre sa page de réservation, plus les réponses qu'il lui a apprises.
// Jamais : son adresse de départ, son téléphone, ses clients, ses chiffres.

export type Plage = { day_of_week: number; start_time: string; end_time: string; centre_id?: string | null }
export type FicheRobot = { texte: string; lien: string; fuseau: string; prestations: Rdv[]; plages: Plage[]; centre: CentreAutoPublic | null; apprises: ReponseApprise[]; calcul: Calcul
  /** Ce qu'une demande de devis peut concerner : les mêmes choix que sur la page de réservation. */
  objets: string[] }

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const SEMAINE = [1, 2, 3, 4, 5, 6, 0]
const ligneTexte = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const prix = (n: number) => (n > 0 ? formatPrice(n) : 'sur devis')

export const dureePour = (p: Rdv, type: string | null): number =>
  vehicleDuration({ duration_minutes: Number(p.duration_minutes) || 60, vehicle_duration_overrides: lireDureesParType(p.vehicle_duration_overrides) }, type)

/** Un centre appelé « 1 », au « 52 rue d’Enghien » : écrit « 1, 52 rue », le robot envoyait le client au 1. */
const nommerCentre = (c: { nom?: string; adresse: string }) => (c.nom ? `centre « ${c.nom} », dont l’adresse est « ${c.adresse} »` : `centre dont l’adresse est « ${c.adresse} »`)

function decrirePrestation(p: Rdv, centre: CentreAutoPublic | null): string {
  const types = (sansChoixDeType(p.vehicle_types) ? [] : p.types) as { id: string; nom: string }[]
  const tarifs = types.length
    ? types.map(t => `${t.nom} : ${prix(vehiclePrice(p as never, t.id))} (${formatDureeFr(dureePour(p, t.id))})`).join(' ; ')
    : `${prix(vehiclePrice(p as never, p.vehicle_types[0]))} (${formatDureeFr(dureePour(p, p.vehicle_types[0]))})`
  const options = ((p.addons ?? []) as { label: string; price: number; description?: string }[]).slice(0, 40)
    .map(o => `${ligneTexte(o.label, 80)} ${Number(o.price) > 0 ? `+${formatPrice(Number(o.price))}` : 'sans supplément'}${ligneTexte(o.description, 120) ? ` (${ligneTexte(o.description, 120)})` : ''}`)
  const lieux = lieuxPossibles(centre, p.lieu_restreint), ids = identifiantsCentresValides(p.centres_ids)
  const ou = !centre ? '' : lieux.length === 2 ? 'à domicile ou au centre' : lieux[0] === 'centre' ? 'au centre seulement' : 'à domicile seulement'
  const lesquels = centre && ids && lieux.includes('centre') ? centresDe(centre).filter(c => c.id && ids.includes(c.id)).map(nommerCentre) : []
  return [`- ${ligneTexte(p.name, 120)}. ${tarifs}`, ligneTexte(p.description, 700), options.length ? `Options : ${options.join(' ; ')}` : '', ou && `Lieu : ${ou}${lesquels.length ? ` (${lesquels.join(', ')})` : ''}`]
    .filter(Boolean).join('\n  ')
}

const decrireHoraires = (plages: Plage[]) => SEMAINE.map(j => {
  const du = plages.filter(p => p.day_of_week === j).sort((a, b) => a.start_time.localeCompare(b.start_time))
  return `${JOURS[j]} ${du.length ? du.map(p => `${heureCourte(p.start_time)}-${heureCourte(p.end_time)}`).join(' et ') : 'fermé'}`
}).join(', ')

function decrireFrais(tiers: PalierDeplacement[] | null | undefined): string {
  if (!tiers?.length || tiers.every(t => !t.fee)) return 'Déplacement : aucun frais indiqué sur la page de réservation.'
  const paliers = tiers.map(t => `jusqu’à ${t.max_km != null ? `${t.max_km} km` : `${t.max_minutes} min de route`} : ${t.fee ? formatPrice(t.fee) : 'gratuit'}`)
  return `Frais de déplacement : ${paliers.join(' ; ')}. Le montant exact s’affiche au moment de réserver, avec l’adresse.`
}

function decrireZone(z: ZoneConfig | undefined): string {
  if (!z?.enabled) return 'Zone : aucune limite réglée.'
  return z.type === 'departments' ? `Zone : départements ${z.departments.join(', ')}.` : `Zone : ${z.radius_km} km autour du laveur${z.type === 'road' ? ' par la route' : ''}. Vérifie avec l’outil.`
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function lireFicheRobot(admin: SupabaseClient<any, any, any>, washer: LaveurIA, apprises: ReponseApprise[], maintenant: number): Promise<FicheRobot> {
  const instant = new Date(maintenant).toISOString()
  const [lues, categories, plagesLues, promo] = await Promise.all([
    lirePrestations({ admin, washer }), lireCategories({ admin, washer }),
    admin.from('availabilities').select('*').eq('washer_id', washer.id),
    // Table absente ou panne : pas de promotion, comme sur la page de réservation.
    admin.from('promotions').select(COLONNES_PROMOTION).eq('washer_id', washer.id).lte('debut', instant).gt('fin', instant).order('debut', { ascending: false }).limit(1).maybeSingle(),
  ])
  if (plagesLues.error) throw new Error('Lecture des horaires impossible')
  const centre = centreAutoPublic(washer.centre_auto), fuseau = fuseauDuLaveur(washer as never)
  const visibles = prestationsSelonLeType(prestationsAffichees(lues.filter(p => lieuxPossibles(centre, p.lieu_restreint).length > 0), quotaPrestations(washer as never)) as never, washer as never) as Rdv[]
  const plages = (plagesLues.data ?? []) as Plage[], lien = lienReservationPublic(washer.slug, SITE_URL_FALLBACK)
  const p = (promo.data ?? null) as unknown as Promotion | null
  const concernees = p?.service_ids?.length ? visibles.filter(v => p.service_ids!.includes(v.id)).map(v => v.name) : null
  const acompte = acompteActif(washer.acompte)
  const besoins = [washer.besoin_prise === true && 'une prise électrique', washer.besoin_eau === true && 'un point d’eau'].filter(Boolean)
  const domicile = !centre || centre.domicile
  const texte = [
    `Entreprise : ${washer.name}`, `Lien pour réserver : ${lien}`,
    `Où : ${[domicile && 'à domicile, chez le client', centre && `au centre, chez le laveur : ${centresDe(centre).map(nommerCentre).join(' ; ')}`].filter(Boolean).join(', ou ')}`,
    `Horaires : ${plages.length ? decrireHoraires(plagesPourLieu(plages, null)) : 'non renseignés'}`,
    ...(centre ? centresDe(centre).filter(c => c.id && plages.some(x => x.centre_id === c.id)).map(c => `Horaires du ${nommerCentre(c)} : ${decrireHoraires(plagesPourLieu(plages, c.id))}`) : []),
    `Réservation pour le jour même : ${washer.reservation_jour_meme === true ? 'possible' : 'non, à partir du lendemain'}`,
    ...(domicile ? [decrireZone(washer.zone_config as ZoneConfig), decrireFrais(washer.travel_fee_tiers as PalierDeplacement[] | null)] : []),
    ...(besoins.length ? [`Sur place, le client doit fournir : ${besoins.join(' et ')}`] : []),
    ...(acompte ? [`Acompte à la réservation : ${acompte.type === 'pourcentage' ? `${acompte.valeur} % du total` : formatPrice(acompte.valeur)}. ${conditionsAcompte(acompte).join(' ')}`] : []),
    ...(p ? [`Promotion en cours : ${libelleRemise(p)} ${concernees ? `sur ${concernees.join(', ')}` : 'sur toutes les prestations'}, jusqu’au ${aujourdhuiParis(new Date(p.fin).getTime(), fuseau)}. La remise est déduite au moment de réserver : ne calcule pas le nouveau prix.`] : promo.error ? [] : ['Promotion en cours : aucune.']),
    'Prestations :', ...(visibles.length ? visibles.map(v => decrirePrestation(v, centre)) : ['- aucune prestation en ligne pour le moment']),
  ].join('\n')
  const calcul: Calcul = { remise: !!p, ...(acompte?.type === 'pourcentage' ? { acompte: acompte.valeur } : {}) }
  return { texte, lien, fuseau, prestations: visibles, plages, centre, apprises, calcul, objets: [...new Set([...(categories.length ? categories.map(c => c.name) : ['Véhicule']), 'Autre'])] }
}

/** La prestation nommée par le robot : le nom exact, sinon la seule qui le contient. */
export function trouverPrestation(prestations: Rdv[], nom: string): Rdv | null {
  const n = sansAccents(nom.trim())
  const exacte = prestations.find(p => sansAccents(String(p.name).trim()) === n)
  if (exacte) return exacte
  const proches = n ? prestations.filter(p => sansAccents(String(p.name)).includes(n)) : []
  return proches.length === 1 ? proches[0] : null
}
