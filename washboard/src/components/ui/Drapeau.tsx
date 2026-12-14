import type { CodePaysChamp } from '@/lib/phoneChamp'

// Drapeaux dessinés en SVG : les drapeaux emoji ne s'affichent pas sous Windows (ils sortent en « FR », « CH »).
// Les départements d'outre-mer portent le tricolore (drapeau officiel). Les territoires du Pacifique et
// Saint-Pierre-et-Miquelon ont des drapeaux complexes (deux pour la Nouvelle-Calédonie) : une pastille avec
// leur code, plutôt qu'un dessin approximatif.

const TRICOLORE: readonly CodePaysChamp[] = ['FR', 'GP', 'MQ', 'GF', 'RE', 'YT']

/** Un drapeau de 24 × 16, au contour discret pour que le blanc reste lisible sur fond clair. */
export function Drapeau({ pays, className = '' }: { pays: CodePaysChamp; className?: string }) {
  if (pays === 'PF' || pays === 'NC' || pays === 'WF' || pays === 'PM') {
    return (
      <span
        aria-hidden
        className={`inline-grid h-4 w-6 shrink-0 place-items-center rounded-[3px] border border-black/20 bg-zinc-200 text-[9px] font-bold leading-none tracking-[.03em] text-zinc-700 dark:border-white/20 dark:bg-zinc-700 dark:text-zinc-200 ${className}`}
      >
        {pays}
      </span>
    )
  }
  return (
    <svg viewBox="0 0 24 16" width="24" height="16" aria-hidden className={`shrink-0 rounded-[3px] ${className}`}>
      {TRICOLORE.includes(pays) && <><rect width="8" height="16" fill="#0055A4" /><rect x="8" width="8" height="16" fill="#FFFFFF" /><rect x="16" width="8" height="16" fill="#EF4135" /></>}
      {pays === 'BE' && <><rect width="8" height="16" fill="#000000" /><rect x="8" width="8" height="16" fill="#FAE042" /><rect x="16" width="8" height="16" fill="#ED2939" /></>}
      {pays === 'CH' && <><rect width="24" height="16" fill="#DA291C" /><rect x="10" y="3" width="4" height="10" fill="#FFFFFF" /><rect x="7" y="6" width="10" height="4" fill="#FFFFFF" /></>}
      {pays === 'DE' && <><rect width="24" height="5.34" fill="#000000" /><rect y="5.33" width="24" height="5.34" fill="#DD0000" /><rect y="10.66" width="24" height="5.34" fill="#FFCE00" /></>}
      {pays === 'ES' && <><rect width="24" height="16" fill="#AA151B" /><rect y="4" width="24" height="8" fill="#F1BF00" /></>}
      {pays === 'LU' && <><rect width="24" height="5.34" fill="#ED2939" /><rect y="5.33" width="24" height="5.34" fill="#FFFFFF" /><rect y="10.66" width="24" height="5.34" fill="#00A1DE" /></>}
      <rect x="0.25" y="0.25" width="23.5" height="15.5" rx="2.75" fill="none" stroke="rgba(0,0,0,.14)" strokeWidth="0.5" />
    </svg>
  )
}
