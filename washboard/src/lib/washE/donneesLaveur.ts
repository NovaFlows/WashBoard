import type { SupabaseClient } from '@supabase/supabase-js'
import { ajouterJours, aujourdhuiParis, bornesInstants, partiesParis } from '@/lib/chiffresPeriode'
import { nomsPrestations } from '@/lib/detailRendezVous'
import { fuseauDuLaveur } from '@/lib/fuseaux'
import { hasFeature, quotaReservations } from '@/lib/plan'
import { revenuNet } from '@/lib/pricing'
import { masquerVerrouillees, seuilsVerrouillage } from '@/lib/reservationsVerrouillees'
import { toutesLesLignes } from '@/lib/supabase/toutesLesLignes'
import type { ServiceAddon, VehicleItem } from '@/types'

// Ce que Wash-E peut savoir des chiffres du laveur qui lui parle : ses rendez-vous d'aujourd'hui et de demain, son chiffre d'affaires du jour, de la semaine et du mois.
// Décidé avec Alexandre le 2026-12-23 : le PRÉNOM du client part chez Anthropic, jamais le nom de famille, le téléphone, l'e-mail ni l'adresse.
//
// Cloisonnement : la lecture est filtrée sur `washer.id` (lu par `requireWasher` depuis la session), jamais sur un identifiant envoyé par l'écran. Le client admin ignore la RLS,
// ce filtre est donc la seule barrière entre deux laveurs, comme sur le tableau de bord. Les réservations verrouillées (au-delà du quota de l'offre) n'y entrent pas : leur nom
// et leur heure sont cachés au laveur, Wash-E ne doit pas les lui révéler. Le chiffre d'affaires n'est donné qu'aux offres qui ont le droit de le voir (`ca_simple`).

/** Les questions qui ont besoin des données : sinon on ne lit rien et rien ne part (moins de requêtes, moins de données chez Anthropic). */
const QUESTION_SUR_SES_DONNEES = /rendez.?vous|\brdv|agenda|planning|journ[ée]e|aujourd|demain|ce matin|cet apr[eè]s|prochain client|chiffre|\b(mon|quel|le|du) ca\b|gagn|revenu|encaiss|recette|cette semaine|ce mois|today|tomorrow|appointment|next client|revenue|turnover|earn|this week|this month|\bhoy\b|ma[ñn]ana|\bcitas?\b|ingresos|facturaci|esta semana|este mes|heute|morgen|termin|umsatz|einnahmen|diese woche|diesen monat/i

export function questionSurSesDonnees(question: string): boolean {
  return QUESTION_SUR_SES_DONNEES.test(question)
}

/** Le premier mot du nom, en lettres : « Thomas Leroy » → « Thomas ». Rien d'autre ne sort (ni nom de famille, ni numéro collé dans le champ). */
export function prenomDe(nom: unknown): string {
  if (typeof nom !== 'string') return ''
  const premier = nom.trim().split(/\s+/)[0] ?? ''
  const lettres = premier.replace(/[^\p{L}'’-]/gu, '').slice(0, 20)
  return lettres
}

export type RdvResume = {
  scheduled_at: string
  status: string
  client_name?: string | null
  booked_price?: number | null
  smart_discount?: number | null
  is_smart_slot?: boolean | null
  verrouillee?: boolean
  services?: { name: string } | { name: string }[] | null
  vehicles_detail?: unknown
  selected_addons?: unknown
}

const STATUTS: Record<string, string> = { pending: 'en attente de confirmation', confirmed: 'confirmé', done: 'terminé', cancelled: 'annulé' }
const eur = (n: number) => `${Math.round(n * 100) / 100} €`.replace('.', ',')
const MAX_PAR_JOUR = 15

/** Toutes les prestations du rendez-vous, ou `null`. Un rendez-vous né d'un devis n'a pas de prestation principale : la sienne est rangée dans `selected_addons`
 *  (vu par Alexandre dans ChatGPT le 2026-12-27 : « les noms des prestations ne sont pas renseignés »). */
export function nomPrestation(b: Pick<RdvResume, 'services' | 'vehicles_detail' | 'selected_addons'>): string | null {
  const services = Array.isArray(b.services) ? b.services[0] : b.services
  const noms = nomsPrestations({ services, vehicles_detail: b.vehicles_detail as VehicleItem[] | null, selected_addons: b.selected_addons as ServiceAddon[] | null })
  return noms.map(n => String(n).slice(0, 60)).join(' + ') || null
}

function ligne(b: RdvResume, fuseau: string): string {
  const heure = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: fuseau }).format(new Date(b.scheduled_at))
  const prenom = prenomDe(b.client_name)
  const prix = revenuNet([{ booked_price: b.booked_price ?? 0, smart_discount: b.smart_discount ?? null, is_smart_slot: b.is_smart_slot ?? null }])
  return `- ${heure} · ${prenom || 'client'} · ${nomPrestation(b) ?? 'prestation'} · ${STATUTS[b.status] ?? b.status} · ${eur(prix)}`
}

/** Le texte glissé dans la question. Pur : tout ce qui est lu en base arrive en paramètre. */
export function resumeDonneesLaveur(args: { rdvs: RdvResume[]; fuseau: string; maintenant?: number; voirCA: boolean; masques?: number }): string {
  const { fuseau, voirCA } = args
  const maintenant = args.maintenant ?? Date.now()
  const aujourdhui = aujourdhuiParis(maintenant, fuseau)
  const demain = ajouterJours(aujourdhui, 1)
  const visibles = args.rdvs.filter(b => !b.verrouillee && b.status !== 'cancelled')
  const jourDe = (b: RdvResume) => partiesParis(b.scheduled_at, fuseau)?.jour ?? ''
  const duJour = (j: string) => visibles.filter(b => jourDe(b) === j).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))

  const bloc = (titre: string, liste: RdvResume[]) => {
    if (liste.length === 0) return `${titre} : aucun rendez-vous.`
    const plus = liste.length > MAX_PAR_JOUR ? `\n(… et ${liste.length - MAX_PAR_JOUR} autres)` : ''
    return `${titre} : ${liste.length} rendez-vous.\n${liste.slice(0, MAX_PAR_JOUR).map(b => ligne(b, fuseau)).join('\n')}${plus}`
  }

  const lignes = [
    `Données de CE laveur, lues à l'instant (nous sommes le ${aujourdhui}).`,
    bloc(`Aujourd'hui (${aujourdhui})`, duJour(aujourdhui)),
    bloc(`Demain (${demain})`, duJour(demain)),
  ]
  if (args.masques) lignes.push(`${args.masques} autre(s) réservation(s) sont masquées au laveur : son offre est au-delà de son quota, il les voit dans l'appli sans le détail.`)

  if (voirCA) {
    const termines = visibles.filter(b => b.status === 'done')
    const dans = (type: 'jour' | 'semaine' | 'mois') => {
      const { debut, fin } = bornesInstants({ type, ref: aujourdhui }, fuseau)
      return termines.filter(b => { const t = new Date(b.scheduled_at).getTime(); return t >= debut.getTime() && t < fin.getTime() })
    }
    const jour = dans('jour'), semaine = dans('semaine'), mois = dans('mois')
    const ca = (l: RdvResume[]) => eur(revenuNet(l.map(b => ({ booked_price: b.booked_price ?? 0, smart_discount: b.smart_discount ?? null, is_smart_slot: b.is_smart_slot ?? null }))))
    lignes.push(`Chiffre d'affaires encaissé (rendez-vous terminés) : aujourd'hui ${ca(jour)}, cette semaine ${ca(semaine)}, ce mois-ci ${ca(mois)} (${mois.length} terminé(s) ce mois-ci).`)
  } else {
    lignes.push(`Chiffre d'affaires : non disponible sur l'offre de ce laveur (il ne le voit pas dans l'appli) : ne donne aucun chiffre d'affaires.`)
  }
  return lignes.join('\n')
}

type Laveur = { id: string; base_address?: string | null; phone?: string | null } & Record<string, unknown>

/** Lit les rendez-vous du laveur (et seulement les siens) et prépare le résumé. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function chargerDonneesLaveur(admin: SupabaseClient<any, any, any>, washer: Laveur, maintenant: number = Date.now()): Promise<string> {
  const fuseau = fuseauDuLaveur(washer)
  const aujourdhui = aujourdhuiParis(maintenant, fuseau)
  const debutSemaine = bornesInstants({ type: 'semaine', ref: aujourdhui }, fuseau).debut
  const debutMois = bornesInstants({ type: 'mois', ref: aujourdhui }, fuseau).debut
  const debut = debutSemaine < debutMois ? debutSemaine : debutMois
  const fin = bornesInstants({ type: 'jour', ref: ajouterJours(aujourdhui, 1) }, fuseau).fin

  const [{ data: lignes, error }, seuils] = await Promise.all([
    toutesLesLignes((a, b) => admin
      .from('bookings')
      .select('scheduled_at, status, client_name, booked_price, smart_discount, is_smart_slot, created_at, saisie_par_laveur, facture_numero, vehicles_detail, selected_addons, services(name)')
      .eq('washer_id', washer.id)
      .gte('scheduled_at', debut.toISOString())
      .lt('scheduled_at', fin.toISOString())
      .order('scheduled_at')
      .order('id')
      .range(a, b)),
    seuilsVerrouillage(admin, washer, quotaReservations(washer as never)),
  ])
  // Une lecture qui échoue ne doit pas devenir « aucun rendez-vous » : Wash-E le dirait au laveur comme un fait.
  if (error) throw new Error('Lecture des rendez-vous impossible')
  const marquees = masquerVerrouillees((lignes ?? []) as unknown as (RdvResume & { created_at?: string | null })[], seuils)
  const masques = marquees.filter(b => b.verrouillee && b.status !== 'cancelled' && (partiesParis(b.scheduled_at, fuseau)?.jour ?? '') >= aujourdhui).length
  return resumeDonneesLaveur({ rdvs: marquees, fuseau, maintenant, voirCA: hasFeature(washer as never, 'ca_simple'), masques })
}
