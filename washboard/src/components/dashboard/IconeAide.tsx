/** Bulle avec un « ? » : écrire à l'équipe. Le « ? » seul se confondrait avec le Guide, la bulle seule avec les messages
 *  des clients. */
export function IconeAide({ taille = 22, trait = 1.7, className }: { taille?: number; trait?: number; className?: string }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={trait} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      <path d="M5 4.5h14a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2h-8.2L6.5 20.5V17H5a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2z" />
      <path d="M10 9.3a2 2 0 1 1 2.9 1.8c-.6.3-.9.7-.9 1.4M12 14.4h.01" />
    </svg>
  )
}

/** Point « l'équipe a répondu », posé sur le coin de l'icône. `fond` : la couleur derrière, pour le liseré. */
export function PointNonLu({ className = '', fond }: { className?: string; fond: string }) {
  return (
    <span aria-hidden className={`absolute h-[11px] w-[11px] rounded-full border-2 ${className}`} style={{ background: 'var(--v2-color-accent)', borderColor: fond }} />
  )
}
