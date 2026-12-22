import { listeUtile } from './voitures'
import { TYPE_UNIQUE } from './prestation'

// Ce qu'on lave dans la catégorie affichée, pour ne pas parler de « véhicule » au-dessus d'un canapé.
//
// Le nom de la catégorie n'est jamais recopié dans la phrase : chaque laveur l'écrit librement, et « Prix selon votre
// Professionnels » ne veut rien dire. On reconnaît les objets courants ; les autres prennent une phrase neutre.

export type ObjetReservation = 'vehicule' | 'canape' | 'matelas' | 'tapis' | 'autre'

const NOMS: [ObjetReservation, RegExp][] = [
  ['vehicule', /voiture|vehicule|\bauto/],
  ['canape', /canape/],
  ['matelas', /matelas/],
  ['tapis', /tapis|moquette/],
]

export function objetDeCategorie(nom: string | null | undefined, types: { id: string; nom: string }[]): ObjetReservation {
  const n = (nom ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const cites = NOMS.filter(([, motif]) => motif.test(n)).map(([objet]) => objet)
  if (cites.length === 1) return cites[0]
  if (cites.length > 1) return 'autre'
  return listeUtile(types) || types.some(t => t.id === TYPE_UNIQUE) ? 'vehicule' : 'autre'
}

export const PHRASES_OBJET: Record<ObjetReservation, { prix: string; titre: string }> = {
  vehicule: { prix: 'Prix selon votre véhicule', titre: 'Votre véhicule' },
  canape: { prix: 'Prix selon votre canapé', titre: 'Votre canapé' },
  matelas: { prix: 'Prix selon votre matelas', titre: 'Votre matelas' },
  tapis: { prix: 'Prix selon votre tapis', titre: 'Votre tapis' },
  autre: { prix: 'Prix selon votre choix', titre: 'Votre choix' },
}
