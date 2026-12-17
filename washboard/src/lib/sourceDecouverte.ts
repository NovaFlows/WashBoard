// Comment le CLIENT a connu le laveur — demandé une fois sur l'écran de
// confirmation, juste après la réservation (voir StepConfirmation).
//
// À ne pas confondre avec `SOURCES_ACQUISITION` (lib/onboarding.ts) : cette
// liste-là répond à une question différente, « comment LE LAVEUR a connu
// WashBoard ? », posée au laveur lui-même à son inscription. Deux publics,
// deux moments, deux colonnes (`washers.acquisition_source` vs
// `bookings.source_decouverte`) — rien ne les relie.
export const SOURCES_DECOUVERTE = [
  { valeur: 'bouche_a_oreille', label: 'Bouche-à-oreille' },
  // Souvent la toute première source d'un laveur mobile, et jusqu'ici
  // invisible : personne ne coche « j'ai vu la camionnette » nulle part.
  { valeur: 'camionnette',      label: 'J’ai vu la camionnette' },
  { valeur: 'instagram',        label: 'Instagram' },
  { valeur: 'tiktok',           label: 'TikTok' },
  { valeur: 'google',           label: 'Google' },
  { valeur: 'autre',            label: 'Autre' },
] as const

export type SourceDecouverte = (typeof SOURCES_DECOUVERTE)[number]['valeur']

export const VALEURS = SOURCES_DECOUVERTE.map(s => s.valeur) as [SourceDecouverte, ...SourceDecouverte[]]

// Le schéma zod de validation serveur (`SourceDecouverteSchema`) vit dans `sourceDecouverteSchema.ts` :
// zod pèse environ 30 Ko et ne doit pas partir vers les écrans qui se contentent de ce fichier.

/** Une valeur de la liste fermée, et rien d'autre. Équivaut à `SourceDecouverteSchema.safeParse(v).success`
 *  (un `z.enum` de chaînes teste l'appartenance à la liste, avec la même égalité que `includes`). */
export function estSourceDecouverte(valeur: unknown): valeur is SourceDecouverte {
  return (VALEURS as readonly unknown[]).includes(valeur)
}

export function libelleSourceDecouverte(valeur: SourceDecouverte): string {
  return SOURCES_DECOUVERTE.find(s => s.valeur === valeur)?.label ?? valeur
}

/** Réponses données, par source, du plus cité au moins cité. Une réservation sans réponse
 *  ne compte ni dans `reponses` ni dans les lignes. */
export function repartitionSources(bookings: { source_decouverte?: string | null }[]): {
  reponses: number
  lignes: { valeur: SourceDecouverte; libelle: string; nombre: number }[]
} {
  const compte = new Map<SourceDecouverte, number>()
  let reponses = 0
  for (const b of bookings) {
    const valeur = b.source_decouverte
    if (!estSourceDecouverte(valeur)) continue
    reponses++
    compte.set(valeur, (compte.get(valeur) ?? 0) + 1)
  }
  const lignes = [...compte]
    .map(([valeur, nombre]) => ({ valeur, libelle: libelleSourceDecouverte(valeur), nombre }))
    .sort((a, b) => b.nombre - a.nombre)
  return { reponses, lignes }
}
