'use client'

import { DiagnosticPwa } from '@/components/dashboard/DiagnosticPwa'
import type { WasherNavigateur } from '@/lib/washerNavigateur'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import ListeReglagesV2 from '@/components/dashboard/ListeReglagesV2'
import PlusMaPageBureau, { type CategorieResume, type PrestationResume } from '@/components/dashboard/plus/PlusMaPageBureau'
import type { Plage } from '@/lib/horaires'
import { infosFacturationManquantes } from '@/lib/facture'
import { police } from '@/components/dashboard/typographieV2'

export { Chevron, NonLus, Ligne, LIGNE_SELECTIONNEE, CarteListe, TitreSection, FilAriane } from '@/components/dashboard/ListeV2'

// « Plus » — refonte 2026, passe 6. Présentation v2 de l'écran de réglages.
// Planche `project/Reglages.dc.html` de la maquette.
//
// Différence de FOND avec l'ancien écran (deux onglets, un formulaire géant) :
// ici, un menu — « rangé par fréquence : de temps en temps / une fois / mon
// compte » (`.claude/agents/refonte.md`, « L'architecture : 5 destinations »).
// Chaque ligne renvoie vers un écran qui a déjà sa route. Aucune requête ni
// aucun calcul n'est dupliqué ici : cet écran est un sommaire, pas une
// nouvelle source de vérité.
//
// « Plus » porte ce que ni la barre du bas ni Chiffres n'atteignent : le
// guide, et pour l'équipe l'outil interne « Support » avec son compteur. Le
// compteur de messages non lus de l'assistance est porté par la ligne « Aide
// et assistance ».

type Props = {
  washer: WasherNavigateur
  /** Nombre de prestations, déjà compté côté serveur pour la barre
   *  d'avancement de `/dashboard/parametres` (voir page.tsx) — réutilisé tel
   *  quel, aucune requête ajoutée. `undefined` si le comptage a échoué : la
   *  ligne affiche alors son libellé sans le nombre plutôt qu'un zéro inventé. */
  servicesCount?: number
  /** Phrase de résumé des horaires (`resumeHoraires`, lib/horaires.ts), calculée par
   *  la page à partir d'une lecture de `availabilities`. `undefined` si la lecture
   *  a échoué : la ligne s'affiche alors sans valeur, jamais avec un « Aucun
   *  horaire » inventé. */
  resumeHoraires?: string
  /** Prestations et plages générales pour les cartes de l'ordinateur ; `undefined` si la lecture a échoué. */
  prestations?: PrestationResume[]
  categories?: CategorieResume[]
  plages?: Plage[]
}

// Page « Plus » sur ordinateur (refonte du 2026-12-24, Yanis : « trop fouillis, on s'y perd »,
// piste B de la maquette « Refonte de la page Plus (ordinateur) ») : à gauche le sous-menu
// (`ListeReglagesV2`, la même colonne de 320px que sur chaque écran qui ouvre un réglage), à
// droite ce que la ligne allumée « Page de réservation » ouvre : l'aperçu de la page, son lien à
// copier, l'offre actuelle et les deux gestes qui en partent (voir la page, régler son apparence).
// Sur téléphone, rien ne change : la liste en tuiles, seule.
//
// La vignette garde sa largeur de 380px (`ApercuPageV2` : un rendu à proportions fixes) ; le bloc
// d'infos passe dessous quand la place manque (`flex-wrap`, plancher de 300px).
export default function ParametresFormV2({ washer, servicesCount, resumeHoraires, prestations, categories, plages }: Props) {
  const grandEcran = useGrandEcran()
  const facturationIncomplete = infosFacturationManquantes(washer).length > 0
  const liste = (
    <ListeReglagesV2
      nom={washer.name}
      slug={washer.slug}
      brandColor={washer.brand_color}
      plan={washer.plan}
      grandfathered={washer.grandfathered}
      servicesCount={servicesCount}
      resumeHoraires={resumeHoraires}
      facturationIncomplete={facturationIncomplete}
      selection={null}
    />
  )

  if (!grandEcran) {
    return (
      <div className={`max-w-3xl mx-auto space-y-6 ${police}`}>
        {liste}
        <DiagnosticPwa />
      </div>
    )
  }

  // Ordinateur : l'en-tête à onglets, puis les cartes de l'onglet « Ma page » (étape 2 de la piste H).
  return (
    <div className={`space-y-6 ${police}`}>
      {liste}
      <PlusMaPageBureau washer={washer} prestations={prestations} categories={categories} plages={plages} />
      <DiagnosticPwa />
    </div>
  )
}
