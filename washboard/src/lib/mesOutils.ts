// « Mes outils » (Alexandre, 2026-12-29) : un seul endroit pour brancher tout ce que le laveur utilise déjà. Règles pures, lues aussi par les écrans.
// Facebook et Instagram Ads, Google Ads et « Formulaire de mon site » sont retirés pour l'instant (Alexandre, 2026-12-30) : gardés dans la branche
// `garde/outils-pubs`, et la réception (`/api/demandes-recues`) marche toujours pour ceux déjà reliés.
// Ajouter un outil : une ligne dans OUTILS, son logo dans `LogoOutil.tsx`, et ce qui s'ouvre dans `MesOutilsV2.tsx`.

export type Famille = 'pubs' | 'reseaux' | 'agenda' | 'ia' | 'automatisations'

export const FAMILLES: readonly { cle: Famille; titre: string; detail: string }[] = [
  { cle: 'pubs', titre: 'Mes pubs', detail: 'Voyez ce que vos pubs vous rapportent.' },
  { cle: 'reseaux', titre: 'Mes réseaux', detail: 'Vos abonnés réservent depuis votre profil, et vous savez d’où ils viennent.' },
  { cle: 'agenda', titre: 'Mon agenda', detail: 'Vos rendez-vous, là où vous regardez déjà votre journée.' },
  { cle: 'ia', titre: 'Mes assistants', detail: 'Gérez WashBoard en leur parlant.' },
  { cle: 'automatisations', titre: 'Mes automatisations', detail: 'WashBoard prévient votre outil à chaque réservation ou annulation.' },
]

/** Ce qui se branche aujourd'hui, plus ce qu'on annonce (`OUTILS_A_VENIR`). */
export const OUTILS = [
  { id: 'pixel', nom: 'Pixel Meta', famille: 'pubs', detail: 'Savoir quelle pub amène des réservations' },
  { id: 'instagram', nom: 'Instagram', famille: 'reseaux', detail: 'Réserver depuis votre profil' },
  { id: 'tiktok', nom: 'TikTok', famille: 'reseaux', detail: 'Réserver depuis votre profil' },
  { id: 'facebook', nom: 'Facebook', famille: 'reseaux', detail: 'Réserver depuis votre Page' },
  { id: 'google', nom: 'Fiche Google', famille: 'reseaux', detail: 'Réserver depuis Google et Maps' },
  { id: 'google-agenda', nom: 'Google Agenda', famille: 'agenda', detail: 'Vos rendez-vous s’y ajoutent tout seuls' },
  { id: 'muse', nom: 'WhatsApp, avec Muse', famille: 'ia', detail: 'Votre planning et vos chiffres dans WhatsApp' },
  { id: 'claude', nom: 'Claude', famille: 'ia', detail: 'Votre planning et vos prix, à la voix' },
  { id: 'chatgpt', nom: 'ChatGPT', famille: 'ia', detail: 'Votre planning et vos prix, à la voix' },
  { id: 'make', nom: 'Make', famille: 'automatisations', detail: 'Arrêter vos relances quand le client réserve' },
  { id: 'zapier', nom: 'Zapier', famille: 'automatisations', detail: 'Arrêter vos relances quand le client réserve' },
  { id: 'autre', nom: 'Un autre outil', famille: 'automatisations', detail: 'Tout outil qui accepte un webhook' },
] as const satisfies readonly { id: string; nom: string; famille: Famille; detail: string }[]

export type Outil = (typeof OUTILS)[number]
export type OutilId = Outil['id']

/** Les outils qui ont leur propre page d'étapes (`/dashboard/parametres/outils/<id>`). */
export const OUTILS_GUIDES = ['make', 'zapier', 'autre'] as const satisfies readonly OutilId[]
export type OutilGuide = (typeof OUTILS_GUIDES)[number]
export const estOutilGuide = (id: string): id is OutilGuide => (OUTILS_GUIDES as readonly string[]).includes(id)

export const nomOutil = (id: OutilId): string => OUTILS.find(o => o.id === id)!.nom

/** Montrés « À venir », sans rien à toucher (Alexandre, 2026-12-30). Celui qui en a déjà branché un garde sa page. */
export const OUTILS_A_VENIR: readonly OutilId[] = ['zapier', 'autre']
export const estAVenir = (id: OutilId, branches: readonly OutilId[]): boolean => OUTILS_A_VENIR.includes(id) && !branches.includes(id)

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

/** Seulement ce qu'on sait vraiment. Un lien posé sur un profil ne se voit pas d'ici : jamais « Branché ». */
export function outilsBranches(b: Branchements): OutilId[] {
  const prevenu = outilPrevenu(b.adresseAlerte)
  return OUTILS.map(o => o.id).filter(id =>
    id === 'google-agenda' ? b.googleAgenda
      : id === 'muse' || id === 'claude' || id === 'chatgpt' ? b.assistants.includes(id)
        : id === 'pixel' ? b.pixel
          : id === prevenu)
}
