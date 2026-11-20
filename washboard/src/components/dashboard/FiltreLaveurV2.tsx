'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Users2 } from 'lucide-react'
import { corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { useT } from '@/components/i18n/I18nProvider'
import { useOffre } from '@/components/dashboard/OffreContext'

// Filtre « Laveur » de l'agenda du manager (offre Business) : tous les rendez-vous, ceux d'un laveur, ou ceux
// pas encore attribués. N'apparaît que pour une entreprise Business qui a au moins un laveur (sinon rien à
// filtrer) ; un autre compte n'a aucun appel de plus. Valeurs : 'tous', 'aucun' (non attribué) ou l'id d'un laveur.

type Membre = { id: string; name: string; active: boolean }

export const TOUS_LES_LAVEURS = 'tous'
export const NON_ATTRIBUE = 'aucun'

export default function FiltreLaveurV2({ valeur, onChange }: { valeur: string; onChange: (v: string) => void }) {
  const { offre } = useOffre()
  if (offre !== 'business') return null
  return <Selecteur valeur={valeur} onChange={onChange} />
}

function Selecteur({ valeur, onChange }: { valeur: string; onChange: (v: string) => void }) {
  const t = useT()
  const [membres, setMembres] = useState<Membre[]>([])
  const [ouvert, setOuvert] = useState(false)
  const [surligne, setSurligne] = useState(0)
  const racine = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let actif = true
    fetch('/api/equipe/membres')
      .then(r => (r.ok ? r.json() : null))
      .then(j => { if (actif && j) setMembres((j.membres ?? []) as Membre[]) })
      .catch(() => { /* filtre facultatif : en cas de panne, il reste masqué */ })
    return () => { actif = false }
  }, [])

  // Fermeture au toucher ailleurs ou sur Échap.
  useEffect(() => {
    if (!ouvert) return
    function dehors(e: PointerEvent) { if (!racine.current?.contains(e.target as Node)) setOuvert(false) }
    function echap(e: KeyboardEvent) { if (e.key === 'Escape') setOuvert(false) }
    document.addEventListener('pointerdown', dehors)
    document.addEventListener('keydown', echap)
    return () => { document.removeEventListener('pointerdown', dehors); document.removeEventListener('keydown', echap) }
  }, [ouvert])

  if (membres.length === 0) return null

  const choix: { valeur: string; libelle: string }[] = [
    { valeur: TOUS_LES_LAVEURS, libelle: t('Tous les laveurs') },
    { valeur: NON_ATTRIBUE, libelle: t('Non attribué') },
    ...membres.map(m => ({ valeur: m.id, libelle: m.active ? m.name : `${m.name} (${t('désactivé')})` })),
  ]
  const courant = choix.find(c => c.valeur === valeur) ?? choix[0]

  function ouvrir() {
    setSurligne(Math.max(0, choix.findIndex(c => c.valeur === valeur)))
    setOuvert(true)
  }
  function choisir(v: string) { onChange(v); setOuvert(false) }

  function touche(e: React.KeyboardEvent) {
    if (!ouvert) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); ouvrir() }
      return
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); setSurligne(i => Math.min(choix.length - 1, i + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSurligne(i => Math.max(0, i - 1)) }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choisir(choix[surligne].valeur) }
  }

  return (
    <div ref={racine} className="relative mt-2 inline-block">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={ouvert}
        aria-label={t('Laveur')}
        onClick={() => (ouvert ? setOuvert(false) : ouvrir())}
        onKeyDown={touche}
        className={`inline-flex h-10 max-w-[70vw] items-center gap-2 rounded-[var(--v2-radius-pilule)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] pl-3.5 pr-3 text-[13.5px] ${corpsFort} text-[color:var(--v2-color-encre)]`}
      >
        <Users2 size={15} aria-hidden className="shrink-0 text-[color:var(--v2-color-gris)]" />
        <span className="truncate">{courant.libelle}</span>
        <ChevronDown size={15} aria-hidden className={`shrink-0 text-[color:var(--v2-color-gris)] transition-transform ${ouvert ? 'rotate-180' : ''}`} />
      </button>
      {ouvert && (
        <ul
          role="listbox"
          aria-label={t('Laveur')}
          className="absolute left-0 top-full z-30 mt-1.5 min-w-[13rem] max-w-[80vw] overflow-hidden rounded-[var(--v2-radius-carte)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-1 shadow-[0_10px_30px_rgba(0,0,0,0.14)]"
        >
          {choix.map((c, i) => {
            const selectionne = c.valeur === courant.valeur
            return (
              <li
                key={c.valeur}
                role="option"
                aria-selected={selectionne}
                onPointerEnter={() => setSurligne(i)}
                onClick={() => choisir(c.valeur)}
                className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-[10px] px-3 text-[14px] ${selectionne ? corpsFort : corps} text-[color:var(--v2-color-encre)] ${i === surligne ? 'bg-[color:var(--v2-filet)]' : ''}`}
              >
                <span className="truncate">{c.libelle}</span>
                {selectionne && <Check size={15} strokeWidth={2.5} aria-hidden className="shrink-0" style={{ color: 'var(--v2-color-vert)' }} />}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
