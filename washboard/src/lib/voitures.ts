// Marques et modèles courants en France, rangés dans le type de véhicule que les laveurs utilisent.
// « Je choisis ma voiture » (page de réservation) : marque, puis modèle, et le type se choisit tout seul.
//
// Liste écrite à la main (Alexandre, 2026-12-11 : « comme Alcopa », qui fait marque puis famille de
// modèle). Aucune base publique ne convenait : celle de l'ADEME ne couvre que les modèles récents,
// sans génération, avec 37 marques. Un modèle absent d'ici n'empêche rien : le client choisit le type.
//
// Format de chaque ligne : « Modèle:c » — c citadine · d citadine 2 portes · b berline · s SUV ·
// m monospace · 7 sept places · u utilitaire. Ajouter un modèle = une entrée, rien d'autre à toucher.

import { classeDeVehicule } from './silhouettesVehicules'

export type ClasseVoiture = 'citadine' | 'citadine_2p' | 'berline' | 'SUV' | 'monospace' | '7places' | 'utilitaire'

const CODES: Record<string, ClasseVoiture> = {
  c: 'citadine', d: 'citadine_2p', b: 'berline', s: 'SUV', m: 'monospace', '7': '7places', u: 'utilitaire',
}

const BRUT: Record<string, string> = {
  "Alfa Romeo": "147:c|159:b|Giulia:b|Giulietta:b|MiTo:c|Stelvio:s|Tonale:s",
  "Audi": "A1:c|A2:c|A3:b|A4:b|A5:b|A6:b|A7:b|A8:b|e-tron:s|Q2:s|Q3:s|Q4 e-tron:s|Q5:s|Q7:s|Q8:s|R8:b|TT:b",
  "BMW": "i3:c|i4:b|iX:s|iX1:s|Série 1:b|Série 2:b|Série 3:b|Série 4:b|Série 5:b|Série 6:b|Série 7:b|Série 8:b|X1:s|X2:s|X3:s|X4:s|X5:s|X6:s|X7:s|Z4:b",
  "Citroën": "Ami:d|Berlingo:m|Berlingo Van:u|C-Elysée:b|C1:d|C2:c|C3:c|C3 Aircross:s|C3 Picasso:m|C4:b|C4 Cactus:s|C4 Picasso:m|C4 SpaceTourer:m|C4 X:b|C5:b|C5 Aircross:s|C5 X:b|Grand C4 Picasso:7|Jumper:u|Jumpy:u|Nemo:u|SpaceTourer:7|ë-C3:c",
  "Cupra": "Ateca:s|Born:b|Formentor:s|Leon:b|Tavascan:s",
  "Dacia": "Bigster:s|Dokker:m|Duster:s|Jogger:7|Lodgy:7|Logan:b|Sandero:c|Sandero Stepway:c|Spring:c",
  "DS": "DS 3:c|DS 3 Crossback:s|DS 4:b|DS 5:b|DS 7:s|DS 9:b",
  "Fiat": "500:d|500L:m|500X:s|600:s|Bravo:b|Doblo:u|Ducato:u|Fiorino:u|Freemont:7|Panda:c|Punto:c|Qubo:m|Scudo:u|Stilo:b|Talento:u|Tipo:b",
  "Ford": "C-Max:m|EcoSport:s|Edge:s|Explorer:s|Fiesta:c|Focus:b|Galaxy:7|Grand C-Max:m|Ka:c|Kuga:s|Mondeo:b|Mustang:b|Mustang Mach-E:s|Puma:s|Ranger:u|S-Max:7|Tourneo Custom:7|Transit:u|Transit Connect:u|Transit Courier:u|Transit Custom:u",
  "Honda": "Accord:b|Civic:b|CR-V:s|e:c|HR-V:s|Jazz:c|ZR-V:s",
  "Hyundai": "Bayon:s|i10:c|i20:c|i30:b|i40:b|Ioniq:b|Ioniq 5:s|ix35:s|Kona:s|Santa Fe:s|Staria:7|Tucson:s",
  "Jaguar": "E-Pace:s|F-Pace:s|F-Type:b|I-Pace:s|XE:b|XF:b",
  "Jeep": "Avenger:s|Cherokee:s|Compass:s|Grand Cherokee:s|Renegade:s|Wrangler:s",
  "Kia": "Carens:m|Ceed:b|EV6:s|Niro:s|Picanto:c|Rio:c|Soul:s|Sorento:s|Sportage:s|Stinger:b|Stonic:s|Venga:c|XCeed:s",
  "Land Rover": "Defender:s|Discovery:s|Discovery Sport:s|Freelander:s|Range Rover:s|Range Rover Evoque:s|Range Rover Sport:s|Range Rover Velar:s",
  "Lexus": "CT:b|ES:b|IS:b|NX:s|RX:s|UX:s",
  "Mazda": "CX-3:s|CX-30:s|CX-5:s|CX-60:s|Mazda2:c|Mazda3:b|Mazda5:m|Mazda6:b|MX-30:s|MX-5:b",
  "Mercedes": "Citan:u|Classe A:b|Classe B:m|Classe C:b|Classe E:b|Classe G:s|Classe S:b|Classe V:7|Classe X:u|CLA:b|CLS:b|EQA:s|EQB:s|EQC:s|EQE:b|EQS:b|GLA:s|GLB:s|GLC:s|GLE:s|GLS:s|Sprinter:u|Vito:u",
  "MG": "HS:s|Marvel R:s|MG3:c|MG4:b|ZS:s",
  "Mini": "Mini 3 portes:d|Mini 5 portes:c|Mini Cabriolet:d|Mini Clubman:b|Mini Countryman:s",
  "Mitsubishi": "ASX:s|Colt:c|Eclipse Cross:s|L200:u|Outlander:s|Pajero:s|Space Star:c",
  "Nissan": "Ariya:s|Interstar:u|Juke:s|Leaf:b|Micra:c|Navara:u|Note:c|NV200:u|Pixo:d|Primastar:u|Pulsar:b|Qashqai:s|X-Trail:s",
  "Opel": "Adam:d|Astra:b|Combo:u|Combo Life:m|Corsa:c|Crossland:s|Grandland:s|Insignia:b|Karl:c|Meriva:m|Mokka:s|Movano:u|Vivaro:u|Zafira:7|Zafira Life:7",
  "Peugeot": "107:d|108:d|206:c|207:c|208:c|2008:s|301:b|307:b|308:b|3008:s|407:b|5008:7|508:b|Bipper:u|Boxer:u|Expert:u|Partner:u|Rifter:m|Traveller:7|e-208:c|e-2008:s",
  "Porsche": "718:b|911:b|Cayenne:s|Macan:s|Panamera:b|Taycan:b",
  "Renault": "Arkana:s|Austral:s|Captur:s|Clio II:c|Clio III:c|Clio IV:c|Clio V:c|Espace IV:7|Espace V:7|Express:u|Fluence:b|Kadjar:s|Kangoo:m|Kangoo Van:u|Koleos:s|Laguna III:b|Master:u|Mégane II:b|Mégane III:b|Mégane IV:b|Mégane E-Tech:b|Modus:c|Rafale:s|Scénic II:m|Scénic III:m|Scénic IV:m|Scénic E-Tech:s|Symbioz:s|Talisman:b|Trafic:u|Twingo II:d|Twingo III:d|Twizy:d|Zoé:c",
  "Seat": "Alhambra:7|Altea:m|Arona:s|Ateca:s|Ibiza:c|Leon:b|Mii:d|Tarraco:s|Toledo:b",
  "Skoda": "Citigo:d|Enyaq:s|Fabia:c|Kamiq:s|Karoq:s|Kodiaq:s|Octavia:b|Rapid:b|Roomster:m|Scala:b|Superb:b|Yeti:s",
  "Smart": "#1:s|Forfour:c|Fortwo:d",
  "Subaru": "BRZ:b|Forester:s|Impreza:b|Outback:s|XV:s",
  "Suzuki": "Across:s|Alto:d|Baleno:c|Celerio:c|Ignis:c|Jimny:s|S-Cross:s|Splash:c|Swift:c|SX4:s|Vitara:s",
  "Tesla": "Model 3:b|Model S:b|Model X:s|Model Y:s",
  "Toyota": "Auris:b|Avensis:b|Aygo:d|Aygo X:c|bZ4X:s|C-HR:s|Camry:b|Corolla:b|Hilux:u|iQ:d|Land Cruiser:s|Prius:b|Proace:u|Proace City:u|RAV4:s|Verso:m|Yaris:c|Yaris Cross:s",
  "Volkswagen": "Amarok:u|Arteon:b|Beetle:c|Caddy:u|Crafter:u|Golf:b|ID.3:b|ID.4:s|ID.5:s|ID.7:b|ID. Buzz:7|Jetta:b|Multivan:7|Passat:b|Polo:c|Scirocco:b|Sharan:7|T-Cross:s|T-Roc:s|Taigo:s|Tiguan:s|Touareg:s|Touran:m|Transporter:u|Up!:d",
  "Volvo": "C30:b|C40:s|S40:b|S60:b|S80:b|S90:b|V40:b|V50:b|V60:b|V70:b|V90:b|XC40:s|XC60:s|XC90:s",
}

export type Modele = { nom: string; classe: ClasseVoiture }

const CATALOGUE: Record<string, Modele[]> = Object.fromEntries(Object.entries(BRUT).map(([marque, liste]) => [
  marque,
  liste.split('|').map(e => { const i = e.lastIndexOf(':'); return { nom: e.slice(0, i), classe: CODES[e.slice(i + 1)] } }),
]))

/** Les marques, dans l'ordre alphabétique. */
export const MARQUES: string[] = Object.keys(CATALOGUE).sort((a, b) => a.localeCompare(b, 'fr'))

/** Les modèles d'une marque, dans l'ordre alphabétique (vide si la marque est inconnue). */
export function modelesDe(marque: string): Modele[] {
  return [...(CATALOGUE[marque] ?? [])].sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true }))
}

/** Dans quel ordre on cherche, parmi les types que le laveur propose pour la prestation. Une classe
 *  qu'il ne propose pas ne se remplace que par sa voisine évidente : au-delà, on ne devine pas un prix. */
const REPLIS: Record<ClasseVoiture, ClasseVoiture[]> = {
  citadine: ['citadine', 'citadine_2p'],
  citadine_2p: ['citadine_2p', 'citadine'],
  berline: ['berline'],
  SUV: ['SUV'],
  monospace: ['monospace', '7places'],
  '7places': ['7places', 'monospace'],
  utilitaire: ['utilitaire'],
}

/** Le type du laveur qui correspond à cette voiture, ou `null` s'il n'en propose aucun. Le type se
 *  reconnaît à son identifiant, ou à son nom quand le laveur l'a ajouté lui-même (« Berlines »). */
export function typePourClasse(classe: ClasseVoiture, types: { id: string; nom: string }[]): string | null {
  for (const voulue of REPLIS[classe]) {
    const trouve = types.find(t => classeDeVehicule(t.id, t.nom) === voulue)
    if (trouve) return trouve.id
  }
  return null
}

/** Ce que le laveur verra dans la réservation : « Renault Clio V ». */
export const nomDeVoiture = (marque: string, modele: string) => `${marque} ${modele}`.trim()

/** Vrai si au moins un des types proposés correspond à une voiture de la liste : sinon le raccourci
 *  n'aurait rien à choisir, on ne l'affiche pas. */
export function listeUtile(types: { id: string; nom: string }[]): boolean {
  return types.some(t => {
    const classe = classeDeVehicule(t.id, t.nom)
    return classe !== undefined && classe in REPLIS
  })
}
