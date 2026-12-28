import Personnage from './Personnage'

/** L'image de « Toute l'équipe » : Léa devant, Hugo et Marc un peu derrière, comme un groupe Snapchat (Alexandre, 2026-12-28). `className` donne la taille. */
export default function TetesGroupe({ className }: { className?: string }) {
  const contour = 'absolute rounded-full ring-2 ring-[color:var(--v2-color-surface)]'
  return (
    <span aria-hidden className={`relative block ${className ?? ''}`}>
      <Personnage id="planning" cadrage="tete" className={`${contour} left-0 top-0 h-[58%] w-[58%]`} />
      <Personnage id="chiffres" cadrage="tete" className={`${contour} right-0 top-0 h-[58%] w-[58%]`} />
      <Personnage id="secretaire" cadrage="tete" className={`${contour} bottom-0 left-[17%] h-[66%] w-[66%]`} />
    </span>
  )
}
