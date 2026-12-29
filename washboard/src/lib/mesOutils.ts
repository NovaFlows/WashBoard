// « Mes outils » (Alexandre, 2026-12-29) : un seul endroit pour brancher tout ce que le laveur utilise déjà. Règles pures, lues aussi par les écrans.
// Ajouter un outil : une ligne dans OUTILS, son logo dans `LogoOutil.tsx`, et ce qui s'ouvre dans `MesOutilsV2.tsx`.

export type Famille = 'pubs' | 'reseaux' | 'agenda' | 'ia' | 'compta' | 'automatisations'

export const FAMILLES: readonly { cle: Famille; titre: string; detail: string }[] = [
  { cle: 'pubs', titre: 'Mes pubs', detail: 'Les demandes de vos pubs arrivent toutes seules dans WashBoard.' },
  { cle: 'reseaux', titre: 'Mes réseaux', detail: 'Vos abonnés réservent depuis votre profil, et vous savez d’où ils viennent.' },
  { cle: 'agenda', titre: 'Mon agenda', detail: 'Vos rendez-vous, là où vous regardez déjà votre journée.' },
  { cle: 'ia', titre: 'Mes assistants', detail: 'Gérez WashBoard en leur parlant.' },
  { cle: 'compta', titre: 'Ma compta', detail: 'Vos factures chez votre comptable, sans les renvoyer une par une.' },
  { cle: 'automatisations', titre: 'Mes automatisations', detail: 'WashBoard prévient votre outil à chaque réservation ou annulation.' },
]

/** `bientot` : affiché, mais rien à brancher aujourd'hui. */
export const OUTILS = [
  { id: 'facebook-ads', nom: 'Facebook et Instagram Ads', famille: 'pubs', detail: 'Recevoir les formulaires de vos pubs' },
  { id: 'google-ads', nom: 'Google Ads', famille: 'pubs', detail: 'Recevoir les formulaires de vos pubs' },
  { id: 'formulaire', nom: 'Formulaire de mon site', famille: 'pubs', detail: 'Tally, Typeform, Wix, WordPress…' },
  { id: 'pixel', nom: 'Pixel Meta', famille: 'pubs', detail: 'Savoir quelle pub amène des réservations' },
  { id: 'instagram', nom: 'Instagram', famille: 'reseaux', detail: 'Réserver depuis votre profil' },
  { id: 'tiktok', nom: 'TikTok', famille: 'reseaux', detail: 'Réserver depuis votre profil' },
  { id: 'facebook', nom: 'Facebook', famille: 'reseaux', detail: 'Réserver depuis votre Page' },
  { id: 'google', nom: 'Fiche Google', famille: 'reseaux', detail: 'Réserver depuis Google et Maps' },
  { id: 'google-agenda', nom: 'Google Agenda', famille: 'agenda', detail: 'Vos rendez-vous s’y ajoutent tout seuls' },
  { id: 'claude', nom: 'Claude', famille: 'ia', detail: 'Votre planning et vos prix, à la voix' },
  { id: 'chatgpt', nom: 'ChatGPT', famille: 'ia', detail: 'Votre planning et vos prix, à la voix' },
  { id: 'dougs', nom: 'Dougs', famille: 'compta', detail: 'Envoyer vos factures', bientot: true },
  { id: 'pennylane', nom: 'Pennylane', famille: 'compta', detail: 'Envoyer vos factures', bientot: true },
  { id: 'indy', nom: 'Indy', famille: 'compta', detail: 'Envoyer vos factures', bientot: true },
  { id: 'make', nom: 'Make', famille: 'automatisations', detail: 'Arrêter vos relances quand le client réserve' },
  { id: 'zapier', nom: 'Zapier', famille: 'automatisations', detail: 'Arrêter vos relances quand le client réserve' },
  { id: 'autre', nom: 'Un autre outil', famille: 'automatisations', detail: 'Tout outil qui accepte un webhook' },
] as const satisfies readonly { id: string; nom: string; famille: Famille; detail: string; bientot?: boolean }[]

export type Outil = (typeof OUTILS)[number]
export type OutilId = Outil['id']

/** Les outils qui ont leur propre page d'étapes (`/dashboard/parametres/outils/<id>`). */
export const OUTILS_GUIDES = ['facebook-ads', 'google-ads', 'formulaire', 'make', 'zapier', 'autre'] as const satisfies readonly OutilId[]
export type OutilGuide = (typeof OUTILS_GUIDES)[number]
export const estOutilGuide = (id: string): id is OutilGuide => (OUTILS_GUIDES as readonly string[]).includes(id)
/** Reçoit des demandes ; les autres guides sont prévenus des réservations. */
export const recoitDesDemandes = (id: OutilGuide): boolean => id === 'facebook-ads' || id === 'google-ads' || id === 'formulaire'

export const nomOutil = (id: OutilId): string => OUTILS.find(o => o.id === id)!.nom

/** À qui appartient l'adresse prévenue à chaque réservation. */
export function outilPrevenu(adresse: string | null | undefined): 'make' | 'zapier' | 'autre' | null {
  if (!adresse) return null
  let hote: string
  try { hote = new URL(adresse).hostname } catch { return 'autre' }
  const chez = (domaine: string) => hote === domaine || hote.endsWith(`.${domaine}`)
  if (chez('make.com') || chez('integromat.com')) return 'make'
  return chez('zapier.com') ? 'zapier' : 'autre'
}

export type Branchements = { googleAgenda: boolean; assistants: readonly string[]; pixel: boolean; adresseAlerte: string | null }

/** Seulement ce qu'on sait vraiment. Les pubs partagent une seule adresse et un lien posé sur un profil ne se voit pas d'ici : jamais « Branché ». */
export function outilsBranches(b: Branchements): OutilId[] {
  const prevenu = outilPrevenu(b.adresseAlerte)
  return OUTILS.map(o => o.id).filter(id =>
    id === 'google-agenda' ? b.googleAgenda
      : id === 'claude' || id === 'chatgpt' ? b.assistants.includes(id)
        : id === 'pixel' ? b.pixel
          : id === prevenu)
}
