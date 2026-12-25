'use client'

import { useImperativeHandle, useRef, useState } from 'react'
import { ChevronRight, Star } from 'lucide-react'
import { BOUTON, CHAMP, PRESSION, corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { Constat } from '@/components/dashboard/PrestationsUiV2'
import { Bloc } from '@/components/dashboard/BlocReglageV2'
import { useT, useLocale } from '@/components/i18n/I18nProvider'

// Recherche de la fiche Google du laveur par son nom, partagée par « Ma note Google »
// et « Demande d'avis Google ». Chaque recherche est facturée par Google : elle part au
// bouton ou à Entrée, jamais à la frappe, et la proposition automatique n'est faite
// qu'une fois par ouverture (`proposer`, appelée par l'écran qui contient ce composant).

export type Fiche = { id: string; nom: string; lieu: string | null; note: number | null; avis: number; memeTelephone: boolean }

type Liste =
  | { etat: 'repos' }
  | { etat: 'chargement'; origine: 'auto' | 'recherche' }
  | { etat: 'ok'; origine: 'auto' | 'recherche'; fiches: Fiche[] }
  | { etat: 'erreur'; message: string | null }

export type ChoixFicheGoogleRef = {
  /** Proposition d'après le nom et le téléphone du laveur ; sans effet après la première. */
  proposer: () => void
  /** Efface la liste affichée (aucune recherche). */
  vider: () => void
}

const LONGUEUR_MIN = 3
const LIEN_CREER_FICHE = 'https://www.google.com/business/'

export const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--v2-color-accent)]/60'

function Note({ fiche }: { fiche: Fiche }) {
  const t = useT()
  const loc = useLocale()
  if (fiche.note == null || fiche.avis <= 0) {
    return <span>{t('Pas encore d’avis')}</span>
  }
  return (
    <span className="inline-flex items-center gap-1">
      <Star size={13} strokeWidth={0} fill="var(--v2-color-ambre)" aria-hidden className="shrink-0" />
      {t('{v0} · {count} avis', {
        v0: fiche.note.toLocaleString(loc, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
        count: fiche.avis,
      })}
    </span>
  )
}

function Ligne({ fiche }: { fiche: Fiche }) {
  const t = useT()
  return (
    <span className="block min-w-0 flex-1">
      <span className={`block text-[14.5px] leading-snug ${corpsFort} text-[color:var(--v2-color-encre)]`}>{fiche.nom}</span>
      <span className={`mt-0.5 block text-[12.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
        {fiche.lieu ?? t('Se déplace chez les clients')}
      </span>
      <span className={`mt-1 block text-[12.5px] leading-snug ${corpsFort} text-[color:var(--v2-color-encre)]`}>
        <Note fiche={fiche} />
      </span>
    </span>
  )
}

type Props = {
  ref?: React.Ref<ChoixFicheGoogleRef>
  /** Appelée au toucher d'une fiche. `true` : choix enregistré, la liste est vidée. */
  onChoisir: (fiche: Fiche) => Promise<boolean | void> | boolean | void
  /** Fiche en cours d'enregistrement (son bouton affiche « Enregistrement… »). */
  enCours?: string | null
  /** Une action est en cours ailleurs sur l'écran : plus de choix ni de recherche. */
  occupe?: boolean
  /** Phrase d'erreur de l'écran, posée sous la liste. */
  erreur?: string | null
  /** Une nouvelle recherche part : l'écran efface son erreur. */
  onRechercher?: () => void
  /** Dans un autre <form> : pas de <form> imbriqué, la recherche part au bouton et à Entrée. */
  dansFormulaire?: boolean
}

export default function ChoixFicheGoogle({ ref, onChoisir, enCours = null, occupe = false, erreur, onRechercher, dansFormulaire }: Props) {
  const t = useT()
  const [requete, setRequete] = useState('')
  const [liste, setListe] = useState<Liste>({ etat: 'repos' })
  const [indice, setIndice] = useState<string | null>(null)
  // Une réponse en retard ne doit pas écraser une requête plus récente.
  const numero = useRef(0)
  const propositionFaite = useRef(false)

  async function chercher(q: string | null) {
    const mien = ++numero.current
    const origine = q === null ? 'auto' : 'recherche'
    setListe({ etat: 'chargement', origine })
    try {
      const res = await fetch(`/api/washer/fiche-google${q === null ? '' : `?q=${encodeURIComponent(q)}`}`)
      const data = await res.json().catch(() => null) as { fiches?: Fiche[]; error?: string } | null
      if (mien !== numero.current) return
      if (!res.ok || !data?.fiches) { setListe({ etat: 'erreur', message: data?.error ?? null }); return }
      setListe({ etat: 'ok', origine, fiches: data.fiches.slice(0, 5) })
    } catch {
      if (mien === numero.current) setListe({ etat: 'erreur', message: null })
    }
  }

  useImperativeHandle(ref, () => ({
    proposer() {
      if (propositionFaite.current) return
      propositionFaite.current = true
      chercher(null)
    },
    vider() { setListe({ etat: 'repos' }) },
  }))

  function rechercher() {
    if (occupe) return
    const q = requete.trim()
    if (q.length < LONGUEUR_MIN) { setIndice(t('Écrivez au moins 3 lettres.')); return }
    setIndice(null)
    onRechercher?.()
    chercher(q)
  }

  async function choisir(fiche: Fiche) {
    if (occupe) return
    if ((await onChoisir(fiche)) === true) setListe({ etat: 'repos' })
  }

  const fiches = liste.etat === 'ok' ? liste.fiches : []
  const miseEnAvant = liste.etat === 'ok' && liste.origine === 'auto' && fiches[0]?.memeTelephone ? fiches[0] : null
  const autres = miseEnAvant ? fiches.slice(1) : fiches
  const chargeAuto = liste.etat === 'chargement' && liste.origine === 'auto'
  const chargeRecherche = liste.etat === 'chargement' && liste.origine === 'recherche'

  const champ = (
    <Bloc titre={t('Nom de votre entreprise sur Google')}>
      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          autoComplete="off"
          autoCapitalize="words"
          spellCheck={false}
          enterKeyHint="search"
          value={requete}
          onChange={e => { setRequete(e.target.value); setIndice(null) }}
          onKeyDown={dansFormulaire ? e => { if (e.key === 'Enter') { e.preventDefault(); rechercher() } } : undefined}
          aria-label={t('Nom de votre entreprise sur Google')}
          className={`${CHAMP} w-auto! min-w-[11rem]! grow-[99] basis-0`}
        />
        <button
          type={dansFormulaire ? 'button' : 'submit'}
          onClick={dansFormulaire ? rechercher : undefined}
          disabled={occupe || chargeRecherche}
          className={`${BOUTON} shrink-0 grow text-[color:var(--v2-color-sur-accent)] ${FOCUS}`}
          style={{ background: 'var(--v2-color-accent)', ...PRESSION }}
        >
          {chargeRecherche ? t('Recherche…') : t('Rechercher')}
        </button>
      </div>
      {indice
        ? <p role="alert" className={`mt-2 text-[12.5px] ${corps} text-[color:var(--v2-color-rouge)]`}>{indice}</p>
        : <p className={`mt-2 text-[12.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{t('Vous ne la voyez pas ? Ajoutez votre ville après le nom.')}</p>}
    </Bloc>
  )

  return (
    <>
      <div aria-live="polite">
        {chargeAuto && (
          <p className={`pb-4 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Recherche de votre fiche…')}</p>
        )}
        {miseEnAvant && (
          <Bloc titre={t('C’est votre fiche ?')}>
            <button
              type="button"
              onClick={() => choisir(miseEnAvant)}
              disabled={occupe}
              className={`block w-full rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-color-accent)] bg-[color:var(--v2-color-accent)]/10 p-3 text-left transition-transform active:scale-[.99] disabled:opacity-60 ${FOCUS}`}
              style={PRESSION}
            >
              <Ligne fiche={miseEnAvant} />
              <span className={`mt-3 flex h-11 items-center justify-center rounded-[var(--v2-radius-bouton)] text-[15px] ${corpsFort} text-[color:var(--v2-color-sur-accent)]`} style={{ background: 'var(--v2-color-accent)' }}>
                {enCours === miseEnAvant.id ? t('Enregistrement…') : t('Oui, c’est ma fiche')}
              </span>
            </button>
          </Bloc>
        )}
      </div>

      {dansFormulaire
        ? <div role="search">{champ}</div>
        : <form onSubmit={e => { e.preventDefault(); rechercher() }} role="search" noValidate>{champ}</form>}

      <div aria-live="polite">
        {chargeRecherche && (
          <p className={`pb-3 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Recherche de votre fiche…')}</p>
        )}
        {liste.etat === 'erreur' && (
          <div className="pb-3">
            <Constat ton="rouge" role="alert">{liste.message ?? t('Recherche impossible pour le moment. Réessayez dans un instant.')}</Constat>
          </div>
        )}
        {liste.etat === 'ok' && liste.origine === 'recherche' && fiches.length === 0 && (
          <div className="pb-3">
            <Constat ton="ambre" role="status">{t('Aucune fiche trouvée. Essayez le nom exact affiché sur Google, avec votre ville.')}</Constat>
          </div>
        )}
        {autres.length > 0 && (
          <div className="pb-3">
            {liste.etat === 'ok' && liste.origine === 'auto' && (
              <p className={`pb-2 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Fiches proches de votre nom')}</p>
            )}
            <ul className="overflow-hidden rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] divide-y divide-[color:var(--v2-filet)]">
              {autres.map(f => (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => choisir(f)}
                    disabled={occupe}
                    className={`flex min-h-14 w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-[color:var(--v2-filet)] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-[color:var(--v2-color-accent)]/60`}
                  >
                    <Ligne fiche={f} />
                    {enCours === f.id
                      ? <span className={`shrink-0 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Enregistrement…')}</span>
                      : <ChevronRight size={18} strokeWidth={2} aria-hidden className="shrink-0 text-[color:var(--v2-color-gris)]" />}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {erreur && <div className="pb-3"><Constat ton="rouge" role="alert">{erreur}</Constat></div>}

      <p className={`pb-3 text-[12.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
        {t('Pas de fiche Google ?')}{' '}
        <a href={LIEN_CREER_FICHE} target="_blank" rel="noopener noreferrer" className={`underline underline-offset-2 ${FOCUS}`}>
          {t('Créez-en une gratuitement')}
        </a>
      </p>
    </>
  )
}
