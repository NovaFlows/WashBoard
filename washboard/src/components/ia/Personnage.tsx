'use client'

import { motion, useReducedMotion, type Transition } from 'framer-motion'

// Les 8 collègues de « Mon équipe » (Alexandre, 2026-12-27), dessinés ici pour pouvoir bouger : ils respirent, clignent des yeux et agitent leur objet.
// Même corps et même tenue pour tous ; la peau, les cheveux, la couleur et l'objet tenu changent. Décoratif : le prénom est toujours écrit à côté.

type Trait = { fond: string; tenue: string; ombre: string; peau: string; joue: string; cheveux: string }
const TRAITS: Record<string, Trait> = {
  secretaire: { fond: '#CFE3FF', tenue: '#2F6BFF', ombre: '#1F52D6', peau: '#F6CDB0', joue: '#EE9F86', cheveux: '#7A3E22' },
  planning: { fond: '#FFE1B8', tenue: '#F08A1D', ombre: '#CF6F0B', peau: '#C98B62', joue: '#B06A46', cheveux: '#2B1D18' },
  page: { fond: '#E4D7FF', tenue: '#7C4DEB', ombre: '#6236C9', peau: '#E3AE86', joue: '#D18666', cheveux: '#35211C' },
  chiffres: { fond: '#C9EEDC', tenue: '#12875C', ombre: '#0B6A47', peau: '#F3C7A6', joue: '#E59A7C', cheveux: '#8D9299' },
  prix: { fond: '#FFD3DA', tenue: '#DE3D5E', ombre: '#B92947', peau: '#F0BE98', joue: '#E08D74', cheveux: '#1F1A24' },
  reponses: { fond: '#C6EEF2', tenue: '#0E8E9E', ombre: '#0A7080', peau: '#FAD6BC', joue: '#F2A48C', cheveux: '#D9853B' },
  publications: { fond: '#FFEBA3', tenue: '#23262F', ombre: '#101218', peau: '#8A5638', joue: '#A35F43', cheveux: '#1D1412' },
  fidelite: { fond: '#DDEDB4', tenue: '#5F8A12', ombre: '#48700A', peau: '#B57A52', joue: '#9C5F3D', cheveux: '#1E1613' },
}
const NOIR = '#22202A'

/** Ce qui passe derrière la tête : longueur, chignon, volume. */
function CheveuxArriere({ id, c }: { id: string; c: string }) {
  switch (id) {
    case 'secretaire': return <circle cx="100" cy="27" r="16" fill={c} />
    case 'page': return <path d="M100 26c-34 0-50 22-48 48-10 6-12 22-4 32-4 14 8 24 20 22h64c12 2 24-8 20-22 8-10 6-26-4-32 2-26-14-48-48-48Z" fill={c} />
    case 'prix': return <path d="M100 30c-32 0-45 22-45 48v44c0 14 8 20 18 20h54c10 0 18-6 18-20V78c0-26-13-48-45-48Z" fill={c} />
    case 'publications': return <circle cx="100" cy="66" r="50" fill={c} />
    default: return null
  }
}
/** Ce qui passe devant le front. */
function CheveuxAvant({ id, c, t }: { id: string; c: string; t: Trait }) {
  switch (id) {
    case 'secretaire': return <path d="M64 82c-4-30 12-46 36-46s40 16 36 46c-4-14-12-22-22-26-12 8-34 8-42 8-4 4-7 10-8 18Z" fill={c} />
    case 'planning': return (
      <>
        <path d="M64 86c-3-8-3-16-1-24h74c2 8 2 16-1 24l-5-14H69l-5 14Z" fill={c} />
        <path d="M62 64c0-22 16-34 38-34s38 12 38 34Z" fill={t.tenue} />
        <path d="M94 56h52c10 0 16 5 16 9 0 2-2 3-5 3H94Z" fill={t.ombre} />
        <circle cx="100" cy="31" r="3.5" fill={t.ombre} />
      </>
    )
    case 'page': return <path d="M64 84c-6-28 8-48 36-48s42 20 36 48c-2-10-6-16-12-20-10 4-20-2-24-8-6 10-18 12-26 12-6 4-9 9-10 16Z" fill={c} />
    case 'chiffres': return (
      <>
        <path d="M64 84c-6-30 10-48 38-48 24 0 38 16 34 48-2-10-4-16-8-22-14 2-36 0-46-8-8 6-14 14-18 30Z" fill={c} />
        <path d="M64 88c0 34 16 46 36 46s36-12 36-46c-3 10-8 15-14 16-8-5-36-5-44 0-6-1-11-6-14-16Z" fill={c} />
      </>
    )
    case 'prix': return <path d="M62 88c-4-34 12-54 38-54s42 20 38 54c-4-8-6-16-6-24H68c0 8-2 16-6 24Z" fill={c} />
    case 'reponses': return <path d="M64 80c-8-14-4-24 2-28-2-8 8-14 14-12 4-8 16-10 22-5 8-5 20-1 22 7 10 1 14 10 11 18 4 6 3 14 1 20-3-8-8-14-14-16-10 4-22 2-28-2-10 6-22 6-30 18Z" fill={c} />
    case 'publications': return <><path d="M66 72c2-22 14-34 34-34s32 12 34 34Z" fill={c} /><path d="M56 60c10-24 78-24 88 0l-5 14c-14-18-64-18-78 0Z" fill="#F2B705" /></>
    case 'fidelite': return ( // cheveux courts et bouclés, barbe courte
      <>
        <path d="M64 84c-6-12-4-22 0-28 0-8 6-14 13-14 5-7 15-9 23-5 8-4 18-2 23 5 7 0 13 6 13 14 4 6 6 16 0 28-2-8-4-14-8-18-18 4-38 4-56 0-4 4-6 10-8 18Z" fill={c} />
        <path d="M65 96c0 26 15 37 35 37s35-11 35-37c-3 8-7 11-12 10-8-4-38-4-46 0-5 1-9-2-12-10Z" fill={c} />
      </>
    )
    default: return null
  }
}
function Accessoire({ id, t }: { id: string; t: Trait }) {
  if (id === 'secretaire') return (
    <g fill="none" stroke={NOIR} strokeWidth="5" strokeLinecap="round">
      <path d="M62 84c-2-32 14-50 38-50s40 18 38 50" />
      <rect x="55" y="80" width="13" height="22" rx="6.5" fill={t.tenue} stroke="none" />
      <rect x="132" y="80" width="13" height="22" rx="6.5" fill={t.tenue} stroke="none" />
      <path d="M63 102c2 12 10 18 22 18" strokeWidth="3.5" />
      <circle cx="87" cy="120" r="4" fill={NOIR} stroke="none" />
    </g>
  )
  if (id === 'page' || id === 'chiffres') return (
    <g fill="rgba(255,255,255,.28)" stroke={NOIR} strokeWidth="3.2">
      {id === 'page' ? <><circle cx="84" cy="88" r="12" /><circle cx="116" cy="88" r="12" /></> : <><rect x="71" y="79" width="25" height="18" rx="5" /><rect x="104" y="79" width="25" height="18" rx="5" /></>}
      <path d="M96 87h8" fill="none" />
    </g>
  )
  if (id === 'prix') return <g fill="#F2B705"><circle cx="63" cy="106" r="4.5" /><circle cx="137" cy="106" r="4.5" /></g>
  return null
}
/** L'objet tenu à la main, qui dit le métier. Dessiné autour de (0, 0), le bas dans la main. */
function Objet({ id }: { id: string }) {
  switch (id) {
    case 'secretaire': return ( // l'agenda
      <g><rect x="-21" y="-46" width="42" height="46" rx="6" fill="#fff" /><path d="M-21-40a6 6 0 0 1 6-6h30a6 6 0 0 1 6 6v6h-42Z" fill="#FF6B57" /><path d="M-10-50v8M10-50v8" stroke={NOIR} strokeWidth="3.5" strokeLinecap="round" />
        <g fill="#C9D3E4">{[-14, -3, 8].map(x => [-28, -17].map(y => <rect key={`${x}${y}`} x={x} y={y} width="7" height="7" rx="2" />))}</g><rect x="-3" y="-17" width="7" height="7" rx="2" fill="#2F6BFF" /></g>
    )
    case 'planning': return ( // le pulvérisateur
      <g><path d="M-13-28h26l3 24a5 5 0 0 1-5 5h-22a5 5 0 0 1-5-5Z" fill="#7FD0F5" /><path d="M-15-12h30l1 8a5 5 0 0 1-5 5h-22a5 5 0 0 1-5-5Z" fill="#3FA9DE" /><rect x="-6" y="-37" width="12" height="10" fill="#fff" /><path d="M-22-49h32c5 0 8 3 8 8v5h-24l-4 7h-5l1-12h-8Z" fill="#E8452F" />
        <g fill="#3FA9DE"><circle cx="-30" cy="-47" r="2.6" /><circle cx="-38" cy="-52" r="2.2" /><circle cx="-38" cy="-42" r="2.2" /></g></g>
    )
    case 'page': return ( // le téléphone, avec la page de réservation
      <g><rect x="-16" y="-54" width="32" height="56" rx="6" fill={NOIR} /><rect x="-13" y="-50" width="26" height="48" rx="3" fill="#fff" /><rect x="-13" y="-50" width="26" height="17" rx="3" fill="#B79CFF" /><rect x="-9" y="-28" width="18" height="3.5" rx="1.7" fill="#D5D3DD" /><rect x="-9" y="-21" width="12" height="3.5" rx="1.7" fill="#D5D3DD" /><rect x="-9" y="-13" width="18" height="7" rx="3.5" fill="#7C4DEB" /></g>
    )
    case 'chiffres': return ( // la tablette et ses barres
      <g><rect x="-28" y="-44" width="56" height="44" rx="6" fill={NOIR} /><rect x="-24" y="-40" width="48" height="36" rx="3" fill="#fff" />
        <g fill="#8FD8B6"><rect x="-18" y="-18" width="8" height="10" rx="2" /><rect x="-7" y="-24" width="8" height="16" rx="2" /></g><rect x="4" y="-33" width="8" height="25" rx="2" fill="#12875C" /></g>
    )
    case 'prix': return ( // l'étiquette
      <g transform="rotate(-14)"><path d="M-17-34 0-54l17 20V0h-34Z" fill="#fff" stroke="#fff" strokeWidth="6" strokeLinejoin="round" /><circle cx="0" cy="-44" r="4" fill="#FFD3DA" stroke="#DE3D5E" strokeWidth="2.5" /><path d="M9-28a8.500 8.500 0 1 0 0 14M-11-23.500H3M-11-18.500H1" fill="none" stroke="#DE3D5E" strokeWidth="3.6" strokeLinecap="round" /></g>
    )
    case 'reponses': return ( // la bulle
      <g><path d="M-26-52h52a8 8 0 0 1 8 8v22a8 8 0 0 1-8 8H6L-6-2v-12h-20a8 8 0 0 1-8-8v-22a8 8 0 0 1 8-8Z" fill="#fff" /><g fill="#0E8E9E"><circle cx="-14" cy="-33" r="4" /><circle cx="0" cy="-33" r="4" /><circle cx="14" cy="-33" r="4" /></g></g>
    )
    case 'publications': return ( // l'appareil photo
      <g><path d="M-12-42h24l4 8h-32Z" fill="#E25A3C" /><rect x="-30" y="-36" width="60" height="38" rx="7" fill="#F4714F" /><circle cx="0" cy="-17" r="14" fill="#fff" /><circle cx="0" cy="-17" r="9.500" fill={NOIR} /><circle cx="3" cy="-20" r="3" fill="#8FC7FF" /><rect x="18" y="-31" width="7" height="5" rx="2" fill="#FFEBA3" /></g>
    )
    case 'fidelite': return ( // le cadeau
      <g><rect x="-22" y="-32" width="44" height="34" rx="5" fill="#fff" /><rect x="-26" y="-40" width="52" height="13" rx="4" fill="#FFE27A" /><path d="M-5-40H5V2H-5Z" fill="#E8452F" /><path d="M0-41c-6-14-20-13-18-5 1 5 10 6 18 5 8 1 17 0 18-5 2-8-12-9-18 5Z" fill="none" stroke="#E8452F" strokeWidth="4.5" strokeLinejoin="round" /></g>
    )
    default: return null
  }
}

/** Vue de face : fond de couleur, buste, visage. `parle` : la bouche bouge (feuille ouverte). `cadrage` « tete » : pour les petites pastilles ; « droite » : entier, calé à droite, pour laisser la place à sa bulle. */
export default function Personnage({ id, parle = false, cadrage = 'buste', className }: { id: string; parle?: boolean; cadrage?: 'buste' | 'tete' | 'droite'; className?: string }) {
  const immobile = useReducedMotion()
  const t = TRAITS[id] ?? TRAITS.secretaire
  // Chacun son rythme : huit personnages qui respirent ensemble feraient mécanique.
  const rang = Math.max(0, Object.keys(TRAITS).indexOf(id))
  const boucle = (duree: number, plus: Transition = {}): Transition => ({ duration: duree, repeat: Infinity, ease: 'easeInOut', delay: rang * 0.35, ...plus })
  const anime = (valeurs: Record<string, number[]>) => (immobile || cadrage === 'tete' ? undefined : valeurs)
  const yeux = id === 'reponses' ? 5 : 4.6

  return (
    <svg viewBox={cadrage === 'tete' ? '44 22 112 112' : '0 0 200 200'} preserveAspectRatio={cadrage === 'droite' ? 'xMaxYMax meet' : 'xMidYMax slice'} aria-hidden className={className} style={{ background: t.fond }}>
      {cadrage !== 'tete' && <circle cx="100" cy="112" r="86" fill="#fff" opacity=".35" />}
      <motion.g animate={anime({ y: [0, 2.2, 0] })} transition={boucle(3.6)}>
        <motion.g style={{ originX: 0.5, originY: 1 }} animate={anime({ rotate: [-1.6, 1.8, -1.6] })} transition={boucle(5.2)}>
          <CheveuxArriere id={id} c={t.cheveux} />
        </motion.g>
        {/* Buste : le polo, son col et son écusson. */}
        <path d="M30 206c0-40 22-56 48-60h44c26 4 48 20 48 60Z" fill={t.tenue} />
        <path d="M52 206c0-14 1-24 4-32M148 206c0-14-1-24-4-32" stroke={t.ombre} strokeWidth="4" strokeLinecap="round" fill="none" />
        <path d="M86 122h28v24c0 9-6 15-14 15s-14-6-14-15Z" fill={t.peau} />
        <path d="M86 132c4 7 24 7 28 0v7c-6 6-22 6-28 0Z" fill={t.joue} opacity=".55" />
        <path d="M84 143 74 152l17 18 9-10 9 10 17-18-10-9c-2 9-8 14-16 14s-14-5-16-14Z" fill={t.ombre} />
        <path d="M71 172c5 6 8 10 8 14a8 8 0 0 1-16 0c0-4 3-8 8-14Z" fill="#fff" />
        <motion.g style={{ originX: 0.5, originY: 1 }} animate={anime({ rotate: [-1.6, 1.8, -1.6] })} transition={boucle(5.2)}>
          <circle cx="63" cy="90" r="8" fill={t.peau} /><circle cx="137" cy="90" r="8" fill={t.peau} />
          <rect x="64" y="40" width="72" height="92" rx="36" fill={t.peau} />
          <ellipse cx="76" cy="103" rx="7" ry="4.6" fill={t.joue} opacity=".65" /><ellipse cx="124" cy="103" rx="7" ry="4.6" fill={t.joue} opacity=".65" />
          <CheveuxAvant id={id} c={t.cheveux} t={t} />
          <motion.g fill={NOIR} style={{ originX: 0.5, originY: 0.5 }} animate={anime({ scaleY: [1, 1, 0.08, 1, 1] })} transition={boucle(4.4, { times: [0, 0.9, 0.94, 0.98, 1], ease: 'linear' })}>
            <ellipse cx="84" cy="89" rx={yeux - 0.4} ry={yeux + 0.6} /><ellipse cx="116" cy="89" rx={yeux - 0.4} ry={yeux + 0.6} />
            <circle cx="85.600" cy="87" r="1.500" fill="#fff" /><circle cx="117.600" cy="87" r="1.500" fill="#fff" />
          </motion.g>
          <path d="M77 77c4-3 9-3 13-1M110 76c4-2 9-2 13 1" stroke={id === 'chiffres' ? '#6F747B' : t.cheveux} strokeWidth="3.4" strokeLinecap="round" fill="none" />
          <path d="M100 92c-2 5-3 8 1 9" stroke={t.joue} strokeWidth="3" strokeLinecap="round" fill="none" />
          <motion.path d="M88 109c5 1 19 1 24 0-1 9-6 13-12 13s-11-4-12-13Z" fill="#fff" stroke={NOIR} strokeWidth="2.4" strokeLinejoin="round" style={{ originX: 0.5, originY: 0 }}
            animate={parle ? anime({ scaleY: [1, 0.45, 1.05, 0.6, 1] }) : undefined} transition={boucle(0.9, { delay: 0, repeat: 3 })} />
          <Accessoire id={id} t={t} />
        </motion.g>
        {/* La main et l'objet du métier. */}
        <motion.g style={{ originX: 0.5, originY: 1 }} animate={anime({ rotate: [-3, 5, -3] })} transition={boucle(2.9)}>
          <g transform="translate(158 176)">
            <g transform="translate(0 -9)"><Objet id={id} /></g>
            <rect x="-15" y="-9" width="30" height="21" rx="10.500" fill={t.peau} />
            <path d="M-6-8v7M2-8v7" stroke={t.joue} strokeWidth="2.400" strokeLinecap="round" />
            <path d="M-17 34c0-14 3-22 8-25h20c6 4 9 12 9 25Z" fill={t.tenue} />
          </g>
        </motion.g>
      </motion.g>
    </svg>
  )
}
