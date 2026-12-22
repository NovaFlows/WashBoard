// Wash-E, le robot de WashBoard : une tête arrondie aux couleurs de la marque, un écran-visage, une goutte d'eau en antenne. Dessiné en vectoriel (net à toutes les
// tailles, rien à charger). Les animations (arrivée, flottement, clignement, salut de la main, mots qui s'affichent) sont ici aussi, préfixées `we-` ; elles s'arrêtent
// toutes quand la personne a demandé de réduire les animations.

const CSS = `
@keyframes we-entree{from{transform:translateX(560px) rotate(12deg);opacity:0}45%{opacity:1}to{transform:none;opacity:1}}
@keyframes we-entree-mobile{from{transform:translateX(340px) rotate(12deg);opacity:0}45%{opacity:1}to{transform:none;opacity:1}}
@keyframes we-flotte{0%,100%{transform:translateY(0)}50%{transform:translateY(-9px)}}
@keyframes we-pop{from{transform:scale(.5);opacity:0}to{transform:scale(1);opacity:1}}
@keyframes we-mot{from{opacity:0;transform:translateY(7px)}to{opacity:1;transform:none}}
@keyframes we-clin{0%,91%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}
@keyframes we-salut{0%,100%{transform:rotate(0)}25%{transform:rotate(-26deg)}70%{transform:rotate(12deg)}}
@keyframes we-glisse{from{transform:translateX(120px);opacity:0}to{transform:none;opacity:1}}
.we-entree{animation:we-entree 1s cubic-bezier(.2,1.2,.35,1) both}
.we-entree-mobile{animation:we-entree-mobile 1s cubic-bezier(.2,1.2,.35,1) both}
.we-flotte{animation:we-flotte 3.4s ease-in-out 1s infinite}
.we-pop-1{transform-origin:100% 80%;animation:we-pop .5s cubic-bezier(.2,1.4,.4,1) 1s both}
.we-pop{transform-origin:100% 80%;animation:we-pop .4s cubic-bezier(.2,1.4,.4,1) both}
.we-mot{display:inline-block;white-space:pre;animation:we-mot .35s ease-out both}
.we-clin{transform-box:fill-box;transform-origin:center;animation:we-clin 4.2s ease-in-out infinite}
.we-salut{transform-box:fill-box;transform-origin:100% 100%;animation:we-salut 1.2s ease-in-out 1.1s 3}
.we-glisse{animation:we-glisse .6s cubic-bezier(.2,1.2,.35,1) both}
@media (prefers-reduced-motion: reduce){.we-entree,.we-entree-mobile,.we-flotte,.we-pop-1,.we-pop,.we-mot,.we-clin,.we-salut,.we-glisse{animation:none !important}}
`

/** À poser une fois à côté de tout ce qui utilise les classes `we-`. */
export function WashEStyles() {
  return <style>{CSS}</style>
}

export function RobotWashE({ size, label, anime = false }: { size: number; label?: string; anime?: boolean }) {
  const a = anime ? 'we-' : ''
  return (
    <svg
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      width={Math.round((size * 132) / 120)}
      height={size}
      viewBox="-12 0 132 120"
      style={{ display: 'block', flex: 'none', overflow: 'visible' }}
    >
      <ellipse cx="60" cy="113" rx="30" ry="5" fill="#16161A" opacity="0.12" />
      <rect x="38" y="96" width="44" height="14" rx="7" fill="#244A70" />
      <g className={anime ? 'we-salut' : undefined}>
        <line x1="18" y1="86" x2="1" y2="60" stroke="#244A70" strokeWidth="9" strokeLinecap="round" />
        <circle cx="-1" cy="56" r="8" fill="#306090" />
      </g>
      <rect x="102" y="52" width="10" height="24" rx="5" fill="#244A70" />
      <rect x="8" y="52" width="10" height="24" rx="5" fill="#244A70" />
      <line x1="60" y1="26" x2="60" y2="19" stroke="#306090" strokeWidth="4" strokeLinecap="round" />
      <path d="M60 1 C56 7 52 11 52 15.5 A8 8 0 0 0 68 15.5 C68 11 64 7 60 1Z" fill="#5FB8E0" />
      <rect x="16" y="24" width="88" height="76" rx="26" fill="#306090" />
      <rect x="26" y="36" width="68" height="50" rx="19" fill="#EAF2FA" />
      <g className={anime ? `${a}clin` : undefined}>
        <ellipse cx="46" cy="58" rx="5.5" ry="7.5" fill="#16161A" />
        <ellipse cx="74" cy="58" rx="5.5" ry="7.5" fill="#16161A" />
        <circle cx="47.8" cy="55" r="2" fill="#fff" />
        <circle cx="75.8" cy="55" r="2" fill="#fff" />
      </g>
      <circle cx="37" cy="70" r="4.5" fill="#F4A9A0" opacity="0.75" />
      <circle cx="83" cy="70" r="4.5" fill="#F4A9A0" opacity="0.75" />
      <path d="M51 69 Q60 79 69 69" stroke="#16161A" strokeWidth="3.5" strokeLinecap="round" fill="none" />
    </svg>
  )
}
