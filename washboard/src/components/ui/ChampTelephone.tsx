'use client'

import { useCallback, useId, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { useT } from '@/components/i18n/I18nProvider'
import { Drapeau } from '@/components/ui/Drapeau'
import ListeIndicatifs from '@/components/ui/ListeIndicatifs'
import {
  PAYS_CHAMP, choisirPays, erreurChamp, etatInitial, evaluer, paysChamp, quitter, saisir,
  type CodePaysChamp, type Resultat,
} from '@/lib/phoneChamp'

// Champ téléphone commun : un indicatif à gauche, le numéro à droite, sans « + » à taper.
// Il ne fabrique aucun format : `valeur` est exactement ce que le parent mettait dans son état
// avant (lib/phoneChamp.ts). Il n'émet qu'après une action de la personne, jamais au montage :
// un numéro enregistré qu'elle ne touche pas reste identique, octet pour octet.
//
// Le parent fournit l'étiquette : `<label id={`${id}-label`} htmlFor={id}>`.

export type VarianteChampTelephone = 'public' | 'v2' | 'entree' | 'ancien'

type Props = {
  /** Id de la case numéro. */
  id: string
  variante: VarianteChampTelephone
  /** Numéro déjà enregistré (canonique ou ancienne saisie libre). */
  valeurInitiale?: string | null
  /** Utilisé seulement si `valeurInitiale` est vide ou illisible. */
  codeParDefaut: CodePaysChamp
  codesAutorises?: readonly CodePaysChamp[]
  onChange: (r: Resultat) => void
  /** Un mobile est exigé (le code de confirmation arrive par SMS). */
  exigerMobile?: boolean
  /** Message du serveur ou du parent, prioritaire sur le nôtre. */
  erreurExterne?: string | null
  /** Couleur de marque du laveur (pages de réservation). */
  accent?: string
  autoFocus?: boolean
  disabled?: boolean
  /** Nom accessible quand il n'y a pas d'étiquette `<label id={`${id}-label`}>`. */
  libelleAccessible?: string
  /** Ligne d'aide sous la case tant que l'indicatif est `si` ; `action` ouvre la liste des indicatifs. */
  aideIndicatif?: { si: CodePaysChamp; question: string; action: string }
}

const STYLES = {
  public: {
    bouton: 'min-h-12 rounded-xl border border-zinc-300 bg-white font-medium text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100',
    saisie: 'min-h-12 rounded-xl border bg-white px-3 py-3 text-zinc-900 outline-none placeholder:text-zinc-400 dark:bg-zinc-900 dark:text-zinc-100',
    bordure: 'border-zinc-300 dark:border-zinc-700',
    erreur: 'border-red-600 dark:border-red-500',
    message: 'font-medium text-red-700 dark:text-red-400',
    lien: 'text-zinc-900 dark:text-zinc-100',
    aide: 'text-zinc-500 dark:text-zinc-400',
  },
  // Même rendu que `CHAMP` de FeuilleV2.tsx, recopié : l'importer ferait entrer la feuille du tableau
  // de bord dans le paquet de la page de réservation.
  v2: {
    bouton: 'h-11 rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] font-semibold text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--v2-color-accent)]/40',
    saisie: 'h-11 rounded-[var(--v2-radius-bouton)] border bg-[color:var(--v2-color-surface)] px-3 text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)] [font-weight:var(--v2-type-corps-poids)] placeholder:text-[color:var(--v2-color-gris)] focus:outline-none focus:ring-2 focus:ring-[color:var(--v2-color-accent)]/40',
    bordure: 'border-[color:var(--v2-filet-fort)]',
    erreur: 'border-[color:var(--v2-color-rouge)] ring-1 ring-[color:var(--v2-color-rouge)]',
    message: 'text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]',
    lien: 'text-[color:var(--v2-color-encre)]',
    aide: 'text-[color:var(--v2-color-gris)]',
  },
  entree: {
    bouton: 'min-h-11 rounded-[10px] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] font-semibold text-[color:var(--v2-color-encre)] hover:border-[color:var(--v2-color-gris)]',
    saisie: 'min-h-9 border-0 bg-transparent py-0.5 font-medium text-[color:var(--v2-color-encre)] outline-none placeholder:font-normal placeholder:text-[color:var(--v2-color-gris)] placeholder:opacity-60',
    bordure: '',
    erreur: '',
    message: 'text-[color:var(--v2-color-encre)]',
    lien: 'text-[color:var(--v2-color-encre)]',
    aide: 'text-[color:var(--v2-color-gris)]',
  },
  ancien: {
    bouton: 'min-h-11 rounded-xl border border-slate-300 bg-white font-medium text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100',
    saisie: 'min-h-11 rounded-xl border bg-white px-4 py-2.5 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500',
    bordure: 'border-slate-300 dark:border-slate-600',
    erreur: 'border-red-600 dark:border-red-500',
    message: 'font-medium text-red-700 dark:text-red-400',
    lien: 'text-slate-900 dark:text-slate-100',
    aide: 'text-slate-500 dark:text-slate-400',
  },
} as const

const chiffresEpeles = (code: CodePaysChamp) => paysChamp(code).indicatif.slice(1).split('').join(' ')

export default function ChampTelephone({
  id, variante, valeurInitiale, codeParDefaut, codesAutorises, onChange, exigerMobile = false, erreurExterne = null, accent, autoFocus, disabled, libelleAccessible, aideIndicatif,
}: Props) {
  const t = useT()
  const liste = codesAutorises ? PAYS_CHAMP.filter(p => codesAutorises.includes(p.code)) : PAYS_CHAMP
  const [etat, setEtat] = useState(() => etatInitial(valeurInitiale, liste.some(p => p.code === codeParDefaut) ? codeParDefaut : (liste[0]?.code ?? 'FR')))
  const [ancre, setAncre] = useState<HTMLElement | null>(null)
  const [mobile, setMobile] = useState(false)
  const [annonce, setAnnonce] = useState('')
  const bouton = useRef<HTMLButtonElement>(null)
  const saisieRef = useRef<HTMLInputElement>(null)
  const idListe = useId()
  const ouvert = ancre !== null
  const idErreur = `${id}-erreur`
  const st = STYLES[variante]
  const pays = paysChamp(etat.code)
  const codes = codesAutorises ?? PAYS_CHAMP.map(p => p.code)

  const erreurLocale = erreurExterne ? null : erreurChamp(etat, { exigerMobile, tutoyer: variante === 'entree' }, t)
  const message = erreurExterne ?? erreurLocale?.texte ?? null
  const lien = erreurLocale?.lien ?? null

  function annoncer(code: CodePaysChamp) {
    setAnnonce(t('Indicatif changé : {pays}, plus {indicatif}', { pays: t(paysChamp(code).libelle), indicatif: paysChamp(code).indicatif.slice(1) }))
  }

  function surSaisie(texte: string) {
    const r = saisir(etat, texte, codes)
    setEtat(r.etat)
    if (r.annonce) annoncer(r.annonce)
    onChange(evaluer(r.etat, exigerMobile))
  }

  function surChoix(code: CodePaysChamp) {
    const suivant = choisirPays(etat, code)
    setEtat(suivant)
    annoncer(code)
    onChange(evaluer(suivant, exigerMobile))
    setAncre(null)
    bouton.current?.focus()
  }

  function ouvrirListe(cible: HTMLElement) {
    setMobile(window.matchMedia('(max-width: 639px)').matches)
    setAncre(a => (a ? null : cible))
  }

  const fermer = useCallback(() => {
    setAncre(null)
    bouton.current?.focus()
  }, [])

  const accentStyle = accent && (variante === 'ancien' || variante === 'public') ? ({ '--tw-ring-color': accent } as React.CSSProperties) : undefined
  const enErreur = !!message

  return (
    <div>
      <div
        role="group"
        {...(libelleAccessible ? { 'aria-label': libelleAccessible } : { 'aria-labelledby': `${id}-label` })}
        className="flex items-stretch gap-2"
      >
        <button
          ref={bouton}
          type="button"
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={ouvert}
          aria-label={t('Indicatif : {pays}, plus {chiffres}. Changer', { pays: t(pays.libelle), chiffres: chiffresEpeles(etat.code) })}
          onClick={e => ouvrirListe(e.currentTarget)}
          className={`flex min-w-[112px] shrink-0 items-center gap-[7px] pl-[11px] pr-2.5 text-[16px] tabular-nums disabled:opacity-60 ${st.bouton}`}
        >
          <Drapeau pays={etat.code} />
          <span>{pays.indicatif}</span>
          <ChevronDown size={14} aria-hidden className="ml-auto opacity-55" />
        </button>
        <input
          ref={saisieRef}
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          enterKeyHint="next"
          autoFocus={autoFocus}
          disabled={disabled}
          value={etat.texte}
          placeholder={pays.exemple}
          aria-label={libelleAccessible}
          aria-invalid={enErreur ? true : undefined}
          aria-describedby={enErreur ? idErreur : undefined}
          onChange={e => surSaisie(e.target.value)}
          onBlur={() => setEtat(quitter)}
          className={`w-full min-w-0 flex-1 text-[16px] disabled:opacity-60 ${st.saisie} ${enErreur ? st.erreur : st.bordure}`}
          style={accentStyle}
        />
      </div>
      {aideIndicatif && etat.code === aideIndicatif.si && (
        <p className={`mt-1 text-xs ${st.aide}`}>
          {aideIndicatif.question}{' '}
          <button
            type="button"
            disabled={disabled}
            aria-haspopup="dialog"
            onClick={() => { if (bouton.current) ouvrirListe(bouton.current) }}
            className={`font-semibold underline underline-offset-2 ${st.lien}`}
          >
            {aideIndicatif.action}
          </button>
        </p>
      )}
      {enErreur && (
        <div id={idErreur} role="alert" className={`mt-2 flex items-start gap-1.5 text-[13px] leading-snug ${st.message}`}>
          {variante === 'public' || variante === 'ancien'
            ? <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden className="mt-px shrink-0"><circle cx="12" cy="12" r="10" /><path d="M12 8v4M12 16h.01" /></svg>
            : <span aria-hidden className="mt-[7px] h-[7px] w-[7px] shrink-0 rounded-full bg-[color:var(--v2-color-rouge)]" />}
          <span>
            {message}
            {lien && (
              <button
                type="button"
                onClick={() => { setEtat(e => choisirPays(e, lien.code)); annoncer(lien.code); onChange(evaluer(choisirPays(etat, lien.code), exigerMobile)); saisieRef.current?.focus() }}
                className={`block min-h-7 text-left font-semibold underline underline-offset-2 ${st.lien}`}
              >
                {lien.texte}
              </button>
            )}
          </span>
        </div>
      )}
      <p className="sr-only" aria-live="polite">{annonce}</p>
      {ancre && (
        <ListeIndicatifs
          idChamp={idListe}
          ancre={ancre}
          mobile={mobile}
          courant={etat.code}
          pays={liste}
          style={variante === 'public' || variante === 'ancien' ? 'clair' : 'v2'}
          accent={variante === 'public' || variante === 'ancien' ? accent ?? '#2563eb' : undefined}
          onChoisir={surChoix}
          onFermer={fermer}
        />
      )}
    </div>
  )
}
