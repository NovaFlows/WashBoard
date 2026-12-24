'use client'

import { useEffect, useRef, useState } from 'react'
import { ChevronRight, Star } from 'lucide-react'
import { Feuille, BOUTON, CHAMP, PRESSION, corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { Constat } from '@/components/dashboard/PrestationsUiV2'
import { Bloc } from '@/components/dashboard/ReglageAutomatismeV2'
import { useT, useLocale } from '@/components/i18n/I18nProvider'

// Ma note Google — feuille de « Apparence de ma page ». Le laveur ne colle plus
// d'identifiant : il touche sa fiche (proposée d'après son nom et son téléphone)
// ou la cherche par nom. Chaque recherche est facturée par Google : elle part au
// bouton ou à Entrée, jamais à la frappe, et la proposition automatique n'est
// faite qu'une fois par ouverture.
// La confirmation est la note relue par `/api/washer/avis-preview`, c'est-à-dire
// ce que la page publique affiche vraiment.

type Fiche = { id: string; nom: string; lieu: string | null; note: number | null; avis: number; memeTelephone: boolean }
type Apercu = { aSource: boolean; aggregate: { value: number; count: number } | null; nom: string | null }
type Liste =
  | { etat: 'repos' }
  | { etat: 'chargement'; origine: 'auto' | 'recherche' }
  | { etat: 'ok'; origine: 'auto' | 'recherche'; fiches: Fiche[] }
  | { etat: 'erreur'; message: string | null }

const LONGUEUR_MIN = 3
const LIEN_CREER_FICHE = 'https://business.google.com/create'

type Props = {
  /** Fiche enregistrée (`null` : aucune). */
  avisGoogle: string | null
  /** `null` si enregistré, sinon la phrase d'erreur. */
  onEnregistrer: (valeur: string | null) => Promise<string | null>
  onClose: () => void
  /** Passe bureau : posée en panneau à côté de l'aperçu, voir `Feuille`. */
  panneau?: boolean
}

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

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--v2-color-accent)]/60'

export default function FeuilleAvisGoogleV2({ avisGoogle, onEnregistrer, onClose, panneau }: Props) {
  const loc = useLocale()
  const t = useT()
  const [requete, setRequete] = useState('')
  const [liste, setListe] = useState<Liste>({ etat: 'repos' })
  const [apercu, setApercu] = useState<'chargement' | Apercu | null>(null)
  const [changer, setChanger] = useState(false)
  const [enCours, setEnCours] = useState<string | 'retrait' | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [indice, setIndice] = useState<string | null>(null)
  const [choisie, setChoisie] = useState<Fiche | null>(null)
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

  async function chargerApercu() {
    setApercu('chargement')
    try {
      const res = await fetch('/api/washer/avis-preview')
      if (!res.ok) { setApercu(null); return }
      const data = await res.json()
      setApercu({ aSource: !!data.aSource, aggregate: data.aggregate ?? null, nom: data.nom ?? null })
    } catch {
      setApercu(null)
    }
  }

  function proposer() {
    if (propositionFaite.current) return
    propositionFaite.current = true
    chercher(null)
  }

  // Ouverture : sans fiche, une seule proposition automatique ; avec une fiche, la note affichée.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement des données à l'ouverture
    if (avisGoogle) chargerApercu()
    else proposer()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une seule fois à l'ouverture
  }, [])

  function rechercher(e: React.FormEvent) {
    e.preventDefault()
    if (enCours) return
    const q = requete.trim()
    if (q.length < LONGUEUR_MIN) { setIndice(t('Écrivez au moins 3 lettres.')); return }
    setIndice(null)
    setErreur(null)
    chercher(q)
  }

  async function choisir(fiche: Fiche) {
    if (enCours) return
    setErreur(null)
    setEnCours(fiche.id)
    const retour = await onEnregistrer(fiche.id)
    setEnCours(null)
    if (retour) { setErreur(retour); return }
    setChoisie(fiche)
    setChanger(false)
    setListe({ etat: 'repos' })
    chargerApercu()
  }

  async function retirer() {
    if (enCours) return
    setErreur(null)
    setEnCours('retrait')
    const retour = await onEnregistrer(null)
    setEnCours(null)
    if (retour) { setErreur(retour); return }
    setChoisie(null)
    setApercu(null)
    setListe({ etat: 'repos' })
  }

  function ouvrirChangement() {
    setChanger(true)
    setErreur(null)
    proposer()
  }

  const enregistree = !!avisGoogle && !changer
  const occupe = enCours !== null
  const nomLu = apercu && apercu !== 'chargement' ? apercu.nom : null
  const fiches = liste.etat === 'ok' ? liste.fiches : []
  const miseEnAvant = liste.etat === 'ok' && liste.origine === 'auto' && fiches[0]?.memeTelephone ? fiches[0] : null
  const autres = miseEnAvant ? fiches.slice(1) : fiches
  const chargeAuto = liste.etat === 'chargement' && liste.origine === 'auto'
  const chargeRecherche = liste.etat === 'chargement' && liste.origine === 'recherche'

  const pied = (
    <button
      type="button"
      onClick={onClose}
      className={`${BOUTON} w-full ${enregistree ? 'text-[color:var(--v2-color-sur-accent)]' : 'border border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-gris)]'} ${FOCUS}`}
      style={{ ...(enregistree ? { background: 'var(--v2-color-accent)' } : {}), ...PRESSION }}
    >
      {enregistree ? t('Terminé') : t('Fermer')}
    </button>
  )

  return (
    <Feuille titre={t('Ma note Google')} sousTitre={t('Facultatif.')} onClose={onClose} pied={pied} panneau={panneau}>
      {enregistree ? (
        <div aria-live="polite">
          <Bloc titre={t('Votre fiche Google')}>
            {(choisie?.nom ?? nomLu) && (
              <p className={`mb-2 text-[15px] leading-snug ${corpsFort} text-[color:var(--v2-color-encre)]`}>{choisie?.nom ?? nomLu}</p>
            )}
            {apercu === 'chargement' && (
              <p className={`text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Vérification de l’aperçu…')}</p>
            )}
            {apercu && apercu !== 'chargement' && (
              apercu.aggregate ? (
                <p role="status" className="flex items-start gap-2">
                  <span className="mt-[7px] h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: 'var(--v2-color-vert)' }} aria-hidden />
                  <span className={`flex min-w-0 flex-wrap items-center gap-x-1.5 text-[13.5px] leading-snug ${corps} text-[color:var(--v2-color-encre)]`}>
                    <span>{t('Affiché sur votre page :')}</span>
                    <span className={`inline-flex items-center gap-1 ${corpsFort}`}>
                      <Star size={13} strokeWidth={0} fill="var(--v2-color-ambre)" aria-hidden />
                      {t('{v0} · {count} avis', {
                        v0: apercu.aggregate.value.toLocaleString(loc, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
                        count: apercu.aggregate.count,
                      })}
                    </span>
                  </span>
                </p>
              ) : (
                <Constat ton="ambre" role="status">
                  {t('Aucune note à afficher pour cette fiche. Elle n’a peut-être pas encore d’avis : sinon, cherchez-la à nouveau.')}
                </Constat>
              )
            )}
            {apercu === null && (
              <Constat ton="ambre" role="status">{t('Impossible de lire votre note pour le moment.')}</Constat>
            )}
          </Bloc>

          {erreur && <div className="pb-3"><Constat ton="rouge" role="alert">{erreur}</Constat></div>}

          <div className="flex flex-wrap gap-2.5 pb-2">
            <button
              type="button"
              onClick={ouvrirChangement}
              disabled={occupe}
              className={`${BOUTON} min-w-[9rem] flex-1 whitespace-nowrap border border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-encre)] ${FOCUS}`}
              style={PRESSION}
            >
              {t('Changer de fiche')}
            </button>
            <button
              type="button"
              onClick={retirer}
              disabled={occupe}
              className={`${BOUTON} min-w-[9rem] flex-1 whitespace-nowrap border border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-rouge)] ${FOCUS}`}
              style={PRESSION}
            >
              {enCours === 'retrait' ? t('Enregistrement…') : t('Retirer')}
            </button>
          </div>
        </div>
      ) : (
        <div>
          <p className={`pb-4 text-[13.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
            {t('Choisissez votre fiche : sa note et son nombre d’avis s’afficheront sur votre page de réservation.')}
          </p>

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

          <form onSubmit={rechercher} role="search" noValidate>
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
                  aria-label={t('Nom de votre entreprise sur Google')}
                  className={`${CHAMP} w-auto! min-w-[11rem]! grow-[99] basis-0`}
                />
                <button
                  type="submit"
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
          </form>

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
              <div className="space-y-2 pb-3">
                <Constat ton="ambre" role="status">{t('Aucune fiche trouvée. Essayez le nom exact affiché sur Google, avec votre ville.')}</Constat>
                <p className={`pl-[15px] text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
                  {t('Pas encore de fiche Google ? Il faut d’abord en créer une.')}{' '}
                  <a href={LIEN_CREER_FICHE} target="_blank" rel="noopener noreferrer" className={`underline underline-offset-2 ${FOCUS}`}>
                    {t('Créer ma fiche Google')}
                  </a>
                </p>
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

          {changer && (
            <button
              type="button"
              onClick={() => { setChanger(false); setErreur(null) }}
              className={`mb-2 inline-flex h-11 items-center px-1 text-[13.5px] ${corpsFort} text-[color:var(--v2-color-gris)] underline underline-offset-2 ${FOCUS}`}
            >
              {t('Garder la fiche actuelle')}
            </button>
          )}
        </div>
      )}
    </Feuille>
  )
}
