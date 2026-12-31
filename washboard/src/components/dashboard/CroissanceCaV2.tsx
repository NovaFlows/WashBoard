'use client'

import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import Link from 'next/link'
import { Minus, TrendingDown, TrendingUp } from 'lucide-react'
import { Compteur } from '@/components/dashboard/Compteur'
import { useLocale, useT } from '@/components/i18n/I18nProvider'
import { croissance, graduations, type EncaisseParJour, type TypeCroissance } from '@/lib/croissanceCa'
import { corps, corpsFort, police } from '@/components/dashboard/typographieV2'

// Accueil sur ordinateur : la croissance du chiffre d'affaires, en euros. Sur téléphone cette carte
// n'existe pas, l'accueil y reste pratique (Alexandre, 2026-12-31).
//
// VERT quand la période fait mieux que la précédente à la même date, GRIS sinon — jamais de rouge :
// un mois plus calme n'est pas une alerte. La flèche et le signe disent la même chose que la couleur.

const hero = `${police} [font-weight:var(--v2-type-hero-poids)] [font-stretch:var(--v2-type-hero-largeur)] tracking-[var(--v2-type-hero-tracking)] tabular-nums`

const nombre = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })
const euros = (v: number) => `${nombre.format(Math.round(v))} €`
const eurosSignes = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${euros(Math.abs(v))}`

const TEXTES: Record<TypeCroissance, { onglet: string; titre: string; comparaison: string; actuel: string; precedent: string }> = {
  semaine: {
    onglet: 'Semaine', titre: 'Chiffre d’affaires de la semaine',
    comparaison: 'par rapport à la semaine dernière, au même jour', actuel: 'Cette semaine', precedent: 'Semaine dernière',
  },
  mois: {
    onglet: 'Mois', titre: 'Chiffre d’affaires du mois',
    comparaison: 'par rapport au mois dernier, à la même date', actuel: 'Ce mois', precedent: 'Mois dernier',
  },
  annee: {
    onglet: 'Année', titre: 'Chiffre d’affaires de l’année',
    comparaison: 'par rapport à l’année dernière, à la même date', actuel: 'Cette année', precedent: 'Année dernière',
  },
}
const TYPES: TypeCroissance[] = ['semaine', 'mois', 'annee']

const HAUTEUR = 176
type Point = { x: number; y: number }

/** Courbe adoucie qui passe par tous les points sans jamais dépasser leurs valeurs (tangentes
 *  limitées de Fritsch-Carlson) : un lissage ordinaire dessinerait de l'argent jamais encaissé. */
function tracer(p: Point[]): string {
  if (p.length === 0) return ''
  if (p.length === 1) return `M${p[0].x},${p[0].y}`
  const pente = p.slice(1).map((b, i) => (b.y - p[i].y) / (b.x - p[i].x))
  const tangente = p.map((_, i) => {
    const a = pente[i - 1]
    const b = pente[i]
    if (a === undefined) return b
    if (b === undefined) return a
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  })
  let d = `M${p[0].x},${p[0].y}`
  for (let i = 1; i < p.length; i++) {
    const dx = (p[i].x - p[i - 1].x) / 3
    d += `C${p[i - 1].x + dx},${p[i - 1].y + tangente[i - 1] * dx} ${p[i].x - dx},${p[i].y - tangente[i] * dx} ${p[i].x},${p[i].y}`
  }
  return d
}

export default function CroissanceCaV2({ parJour, aujourdhui }: { parJour: EncaisseParJour; aujourdhui: string }) {
  const t = useT()
  const [type, setType] = useState<TypeCroissance>('mois')
  const c = useMemo(() => croissance(type, parJour, aujourdhui), [type, parJour, aujourdhui])
  const textes = TEXTES[type]
  const hausse = c.ecart > 0
  const couleur = hausse ? 'var(--v2-color-croissance)' : 'var(--v2-color-gris)'
  const Fleche = hausse ? TrendingUp : c.ecart < 0 ? TrendingDown : Minus

  return (
    <section className="rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-5">
      <div className="flex flex-wrap-reverse items-end justify-between gap-x-4 gap-y-3">
        <div>
          <h2 className={`text-[13px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>{t(textes.titre)}</h2>
          <p className={`mt-1.5 whitespace-nowrap text-[46px] leading-none ${hero}`}><Compteur valeur={c.total} formater={euros} /></p>
        </div>
        <div className="flex shrink-0 gap-0.5 rounded-[12px] bg-[color:var(--v2-filet)] p-[3px]" role="group" aria-label={t('Période')}>
          {TYPES.map(cle => (
            <button
              key={cle}
              type="button"
              aria-pressed={type === cle}
              onClick={() => setType(cle)}
              className={`h-8 rounded-[9px] px-3 text-[12.5px] ${corpsFort} transition-colors ${
                type === cle
                  ? 'bg-[color:var(--v2-color-surface)] shadow-[0_1px_3px_rgba(0,0,0,.14)]'
                  : 'text-[color:var(--v2-color-gris)] hover:text-[color:var(--v2-color-encre)]'
              }`}
            >
              {t(TEXTES[cle].onglet)}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[14px] tabular-nums ${corpsFort}`}
          style={{ color: couleur, backgroundColor: `color-mix(in srgb, ${couleur} 12%, transparent)` }}
        >
          <Fleche size={16} strokeWidth={2.4} aria-hidden />
          <Compteur valeur={c.ecart} formater={eurosSignes} />
          {c.pourcent !== null && <span>({c.pourcent > 0 ? '+' : c.pourcent < 0 ? '−' : ''}{nombre.format(Math.abs(c.pourcent))} %)</span>}
        </span>
        <span className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t(textes.comparaison)}</span>
      </div>

      {/* `key` : changer de période redessine la courbe depuis la gauche. */}
      <Courbe key={type} type={type} c={c} couleur={couleur} />

      <div className={`mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-[3px] w-4 rounded-full" style={{ backgroundColor: couleur }} />
          {t(textes.actuel)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="w-4 border-t-2 border-dashed border-[color:var(--v2-color-encre-pale)]" />
          {t(textes.precedent)}
        </span>
        <Link href="/dashboard/chiffres" className={`ml-auto ${corpsFort} text-[color:var(--v2-color-accent)] hover:underline`}>
          {t('Voir mes chiffres')}
        </Link>
      </div>
    </section>
  )
}

function Courbe({ type, c, couleur }: { type: TypeCroissance; c: ReturnType<typeof croissance>; couleur: string }) {
  const t = useT()
  const loc = useLocale()
  const textes = TEXTES[type]
  const zone = useRef<HTMLDivElement>(null)
  const [lu, setLu] = useState<number | null>(null)

  // Un mois de 28 jours face à un mois de 31 : l'axe prend le plus long des deux.
  const n = Math.max(c.jours.length, c.precedent.length)
  const paliers = graduations(Math.max(c.total, ...c.precedent))
  const max = paliers[paliers.length - 1]
  const x = (i: number) => (i / (n - 1)) * 100
  const y = (v: number) => 100 - (v / max) * 100
  const points = (valeurs: number[]) => valeurs.map((v, i) => ({ x: x(i), y: y(v) }))

  const aujourdhui = c.actuel.length - 1
  const trait = tracer(points(c.actuel))
  const date = (jour: string, options: Intl.DateTimeFormatOptions) =>
    new Date(`${jour}T00:00:00Z`).toLocaleDateString(loc, { ...options, timeZone: 'UTC' })

  const reperes = c.jours.flatMap((jour, i) => {
    const quantieme = Number(jour.slice(8))
    if (type === 'semaine') return [{ i, texte: date(jour, { weekday: 'short' }) }]
    if (type === 'annee') return quantieme === 1 ? [{ i, texte: date(jour, { month: 'short' }) }] : []
    return quantieme === 1 || (quantieme % 5 === 0) ? [{ i, texte: String(quantieme) }] : []
  })

  const viser = (e: PointerEvent<HTMLDivElement>) => {
    const r = zone.current?.getBoundingClientRect()
    if (!r?.width) return
    setLu(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))))
  }
  const auClavier = (e: KeyboardEvent<HTMLDivElement>) => {
    const depart = lu ?? aujourdhui
    if (e.key === 'ArrowLeft') setLu(Math.max(0, depart - 1))
    else if (e.key === 'ArrowRight') setLu(Math.min(n - 1, depart + 1))
    else if (e.key === 'Home') setLu(0)
    else if (e.key === 'End') setLu(n - 1)
    else if (e.key === 'Escape') { setLu(null); return }
    else return
    e.preventDefault()
  }

  const rond = (i: number, v: number, fond: string, classe = '') => (
    <span
      aria-hidden
      className={`pointer-events-none absolute h-[11px] w-[11px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[color:var(--v2-color-surface)] ${classe}`}
      style={{ left: `${x(i)}%`, top: `${y(v)}%`, backgroundColor: fond }}
    />
  )

  return (
    <div className="mt-6 flex gap-3">
      <div className={`relative w-[52px] shrink-0 text-right text-[11px] tabular-nums ${corps} text-[color:var(--v2-color-gris)]`} style={{ height: HAUTEUR }} aria-hidden>
        {paliers.map(p => (
          <span key={p} className="absolute right-0 -translate-y-1/2 whitespace-nowrap" style={{ top: `${y(p)}%` }}>{euros(p)}</span>
        ))}
      </div>
      <div className="min-w-0 flex-1 pr-2">
        <div
          ref={zone}
          role="group"
          tabIndex={0}
          aria-label={`${t(textes.titre)} : ${euros(c.total)}, ${eurosSignes(c.ecart)} ${t(textes.comparaison)}.`}
          onPointerMove={viser}
          onPointerDown={viser}
          onPointerLeave={() => setLu(null)}
          onKeyDown={auClavier}
          onBlur={() => setLu(null)}
          className="relative rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[color:var(--v2-color-accent)]"
          style={{ height: HAUTEUR }}
        >
          {paliers.map(p => (
            <span key={p} aria-hidden className={`absolute inset-x-0 h-px ${p === 0 ? 'bg-[color:var(--v2-filet-fort)]' : 'bg-[color:var(--v2-filet)]'}`} style={{ top: `${y(p)}%` }} />
          ))}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="wb-courbe absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            <defs>
              <linearGradient id="croissance-ca-fond" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" style={{ stopColor: couleur, stopOpacity: 0.22 }} />
                <stop offset="1" style={{ stopColor: couleur, stopOpacity: 0 }} />
              </linearGradient>
            </defs>
            <path d={tracer(points(c.precedent))} fill="none" stroke="var(--v2-color-encre-pale)" strokeWidth={2} strokeDasharray="4 5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            <path d={`${trait}L${x(aujourdhui)},100L0,100Z`} fill="url(#croissance-ca-fond)" />
            <path d={trait} fill="none" stroke={couleur} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {lu === null && rond(aujourdhui, c.total, couleur, 'wb-courbe-point')}
          {lu !== null && (
            <>
              <span aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-[color:var(--v2-color-encre-pale)]" style={{ left: `${x(lu)}%` }} />
              {lu < c.precedent.length && rond(lu, c.precedent[lu], 'var(--v2-color-gris)')}
              {lu <= aujourdhui && rond(lu, c.actuel[lu], couleur)}
              <div
                role="status"
                className="pointer-events-none absolute top-0 z-10 min-w-[178px] rounded-[12px] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-3 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,.14)]"
                style={{ left: `${x(lu)}%`, transform: x(lu) > 55 ? 'translateX(calc(-100% - 14px))' : 'translateX(14px)' }}
              >
                {lu < c.jours.length && (
                  <p className={`pb-1.5 text-[12px] ${corps} text-[color:var(--v2-color-gris)] first-letter:uppercase`}>
                    {date(c.jours[lu], type === 'annee' ? { day: 'numeric', month: 'long' } : { weekday: 'long', day: 'numeric', month: 'long' })}
                  </p>
                )}
                {[
                  ...(lu <= aujourdhui ? [{ cle: 'actuel', nom: textes.actuel, valeur: c.actuel[lu], fond: couleur }] : []),
                  ...(lu < c.precedent.length ? [{ cle: 'precedent', nom: textes.precedent, valeur: c.precedent[lu], fond: 'var(--v2-color-encre-pale)' }] : []),
                ].map(l => (
                  <p key={l.cle} className="flex items-center gap-2 py-0.5 text-[13px]">
                    <span aria-hidden className="h-[3px] w-3 shrink-0 rounded-full" style={{ backgroundColor: l.fond }} />
                    <span className={`flex-1 whitespace-nowrap ${corps} text-[color:var(--v2-color-gris)]`}>{t(l.nom)}</span>
                    <span className={`tabular-nums ${corpsFort}`}>{euros(l.valeur)}</span>
                  </p>
                ))}
              </div>
            </>
          )}
        </div>
        <div className={`relative mt-2.5 h-4 text-[11px] ${corps} text-[color:var(--v2-color-gris)]`} aria-hidden>
          {reperes.map(r => (
            <span
              key={r.i}
              className={`absolute whitespace-nowrap ${r.i === 0 ? '' : r.i === n - 1 ? '-translate-x-full' : '-translate-x-1/2'}`}
              style={{ left: `${x(r.i)}%` }}
            >
              {r.texte}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
