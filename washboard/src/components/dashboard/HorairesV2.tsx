'use client'

import { useEffect, useMemo, useState } from 'react'
import type { Availability, Unavailability } from '@/types'
import { useHorairesV2 } from '@/hooks/useHorairesV2'
import { useConges } from '@/hooks/useConges'
import { BOUTON, PRESSION, corps, corpsFort, titre } from '@/components/dashboard/FeuilleV2'
import { CarteListe, Chevron, Ligne } from '@/components/dashboard/ListeV2'
import FeuillePlageV2 from '@/components/dashboard/FeuillePlageV2'
import FeuilleJourV2 from '@/components/dashboard/FeuilleJourV2'
import HorairesEtatVideV2, { type ModeleHoraires } from '@/components/dashboard/HorairesEtatVideV2'
import { CongesAVenir, FeuilleAjoutConge, FeuilleSuppressionConge } from '@/components/dashboard/CongesV2'
import { ConfirmationSuppression, Constat, Interrupteur, nom } from '@/components/dashboard/PrestationsUiV2'
import { FUSEAU, formatHeure, toDateStr } from '@/lib/dateUtils'
import { libelleFuseau } from '@/lib/fuseaux'
import { useFuseau } from '@/components/FuseauContext'
import { enregistrerProfil } from '@/lib/profilApi'
import {
  FERME, JOURS_AFFICHES, NOMS_JOURS, congesAVenir, libelleJour, libellePlage, plagesDuJour, phraseEchecAjout, resumeHoraires,
} from '@/lib/horaires'
import { FOND_MASQUE, useRetourApresFeuille } from '@/hooks/useRetourApresFeuille'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import ListeReglagesV2, { type ReglagesListeProps } from '@/components/dashboard/ListeReglagesV2'
import RetourV2 from '@/components/dashboard/RetourV2'
import { useT } from '@/components/i18n/I18nProvider'
import { plagesGenerales, plagesPropres } from '@/lib/horairesCentre'

// « Horaires » — refonte 2026, destination NEUVE de « Plus » (la maquette n'a
// aucun écran pour gérer les horaires ; Alexandre, 2026-09-24 : « avec le même
// design que les autres pages et les mêmes fonctionnalités qu'avant la
// refonte »).
//
// Ce que l'écran configure, c'est ce que le client final voit à l'étape « Choisissez
// un créneau » de la page de réservation (`StepSlot`) : le chemin qui rapporte
// l'argent. Aucune plage = aucun jour réservable. La logique vient de
// `lib/horaires.ts` (testée), les appels de `lib/horairesApi.ts`, l'état de
// `useHorairesV2` (plages) et `useConges` (congés, le même hook que l'agenda et le
// site) — cet écran et ses feuilles ne contiennent que de la présentation.
//
// Une seule carte, sept lignes lundi → dimanche (en base dimanche = 0). Toute la
// ligne ouvre la feuille du jour ; « Fermé » en gris pour un jour sans plage
// (jamais « Indisponible » : ce mot désigne les congés). Volontairement absent :
// tout avertissement « cette durée ne tient dans aucune plage » — il ne vit que
// dans l'écran Prestations (Alexandre, commit 853d440).

type FeuilleOuverte =
  | { quoi: 'jour'; jour: number }
  | { quoi: 'ajout'; jours: number[] }
  | null

/** Un centre auto du laveur, avec son identifiant (les centres sans identifiant ne peuvent pas avoir d'horaires propres). */
export type CentreHoraires = { id: string; nom: string; adresse: string }

type Props = {
  /** Toutes les plages : les générales et celles rattachées à un centre (`centre_id`). */
  availabilities: Availability[]
  /** Centres auto du laveur, à partir de deux : sans eux, l'écran reste celui d'avant. */
  centres?: CentreHoraires[]
  unavailabilities: Unavailability[]
  teamSize: number
  /** Réglage `reservation_jour_meme` (éteint par défaut, comme sur le site). */
  jourMemeAutorise: boolean
  /** Adresse de départ renseignée : sans elle, le trajet du jour même n'est vérifié que s'il y a déjà un rendez-vous. */
  adresseDepart: boolean
  /** La lecture des horaires ou des congés a échoué : on n'affiche PAS un écran
   *  vide (le laveur le prendrait pour son état réel et referait sa semaine, ou
   *  croirait ses congés levés). */
  lectureIncomplete: boolean
  /** Liste « Plus », affichée à gauche sur grand écran (voir `ListeReglagesV2.tsx`). */
  liste: ReglagesListeProps
}

export default function HorairesV2({ availabilities, centres = [], unavailabilities, teamSize, jourMemeAutorise, adresseDepart, lectureIncomplete, liste }: Props) {
  const t = useT()
  const h = useHorairesV2(availabilities)
  const grandEcran = useGrandEcran()
  const { plages: toutesPlages } = h

  // Horaires par centre (lib/horairesCentre.ts) : « portée » = null pour les horaires généraux, sinon
  // l'identifiant du centre dont on règle les horaires. Un centre sans plage à lui suit les généraux.
  const [portee, setPortee] = useState<string | null>(null)
  const centreActif = centres.find(c => c.id === portee) ?? null
  const generales = useMemo(() => plagesGenerales(toutesPlages), [toutesPlages])
  const propres = useMemo(() => (centreActif ? plagesPropres(toutesPlages, centreActif.id) : []), [toutesPlages, centreActif])
  const suitGeneral = centreActif !== null && propres.length === 0
  // Ce que l'écran montre et modifie : les plages du centre choisi, sinon les générales.
  const plages = centreActif && !suitGeneral ? propres : generales
  const {
    unavails, addModal, setAddModal, delModal, setDelModal, uSaving, uErreur,
    openAddModal, isFullyUnavailable, saveUnavail, deleteUnavail,
  } = useConges({ initialUnavailabilities: unavailabilities, teamSize })

  const [arriveeDirecte, fondMasque] = useRetourApresFeuille(!!addModal, '/dashboard/parametres#horaires')
  // `#conges` (« + Ajouter des congés » de Plus) : la feuille de congé s'ouvre tout de suite.
  // L'ancre est retirée aussitôt, pour qu'un rechargement ne la rouvre pas.
  useEffect(() => {
    if (window.location.hash !== '#conges') return
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
    if (!lectureIncomplete) { arriveeDirecte(); openAddModal(new Date()) }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ancre lue une fois, au montage
  }, [])

  const [feuille, setFeuille] = useState<FeuilleOuverte>(null)
  const [retrait, setRetrait] = useState<Availability | null>(null)
  const [retraitEnCours, setRetraitEnCours] = useState(false)
  const [retraitErreur, setRetraitErreur] = useState<string | null>(null)
  // Échec partiel d'un raccourci de l'état vide : la liste n'est plus vide (des
  // jours ont été créés), le message ne peut donc plus vivre dans l'état vide.
  const [banniere, setBanniere] = useState<string | null>(null)
  const [copieEnCours, setCopieEnCours] = useState(false)
  const [retourOuvert, setRetourOuvert] = useState(false)
  const [retourEnCours, setRetourEnCours] = useState(false)
  const [retourErreur, setRetourErreur] = useState<string | null>(null)

  const [jourMeme, setJourMeme] = useState(jourMemeAutorise)
  const [jourMemeEnCours, setJourMemeEnCours] = useState(false)
  const [jourMemeErreur, setJourMemeErreur] = useState<string | null>(null)

  // L'affichage suit la base, pas le doigt : on n'inverse l'interrupteur qu'une fois l'écriture faite.
  async function basculerJourMeme() {
    if (jourMemeEnCours) return
    setJourMemeEnCours(true)
    setJourMemeErreur(null)
    const r = await enregistrerProfil({ reservation_jour_meme: !jourMeme })
    setJourMemeEnCours(false)
    if (r.ok) setJourMeme(!jourMeme)
    else setJourMemeErreur(r.message)
  }

  // Déduit de l'adresse et du téléphone (lib/fuseaux.ts), jamais choisi ici.
  const fuseau = useFuseau()

  // L'état vide (raccourcis « Lun–Ven 8h–18h ») ne vaut que pour les horaires généraux.
  const vide = !centreActif && generales.length === 0
  const [aujourdhui] = useState(() => toDateStr(new Date()))
  const conges = useMemo(() => congesAVenir(unavails, aujourdhui), [unavails, aujourdhui])

  const ouvrirAjout = (jours: number[]) => setFeuille({ quoi: 'ajout', jours })
  const fermerFeuille = () => setFeuille(null)

  async function ajouterDepuisFeuille(jours: number[], debut: string, fin: string) {
    const resultats = await h.ajouter(jours, debut, fin, centreActif?.id)
    if (resultats && !phraseEchecAjout(resultats)) setBanniere(null)
    return resultats
  }

  // Premier réglage propre à un centre : on copie les horaires généraux, le laveur les retouche ensuite.
  async function reglerCentre() {
    if (!centreActif || copieEnCours) return
    setCopieEnCours(true)
    setBanniere(null)
    const message = await h.copierVers(centreActif.id, generales)
    setCopieEnCours(false)
    if (message) setBanniere(message)
  }

  async function revenirAuxGeneraux() {
    if (!centreActif || retourEnCours) return
    setRetourEnCours(true)
    setRetourErreur(null)
    const message = await h.retirerPlusieurs(propres.map(p => p.id))
    setRetourEnCours(false)
    if (message) { setRetourErreur(message); return }
    setRetourOuvert(false)
  }

  // Raccourci de l'état vide, un tap (voir HorairesEtatVideV2 — retirable). Si
  // rien n'a été créé, l'erreur est dite sur place ; si des jours l'ont été, la
  // liste apparaît et la bannière dit ce qui manque.
  async function creerDepuisModele(modele: ModeleHoraires): Promise<string | null> {
    const resultats = await h.ajouter(modele.jours, modele.debut, modele.fin)
    if (resultats === null) return null
    const phrase = phraseEchecAjout(resultats)
    if (!phrase) { setBanniere(null); return null }
    if (resultats.some(r => r.ok)) {
      setBanniere(t('{phrase} Complétez avec « + Plage ».', { phrase }))
      return null
    }
    return phrase
  }

  function demanderRetrait(plage: Availability) {
    setRetraitErreur(null)
    setRetrait(plage)
  }

  async function confirmerRetrait() {
    if (!retrait || retraitEnCours) return
    setRetraitEnCours(true)
    setRetraitErreur(null)
    const message = await h.retirer(retrait.id)
    setRetraitEnCours(false)
    if (message) { setRetraitErreur(message); return }
    setRetrait(null)
  }

  const contenu = (
    <div
      className={grandEcran
        ? 'text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]'
        : 'max-w-3xl mx-auto -mx-3 sm:-mx-4 -mt-6 px-3 sm:px-4 pt-3 pb-6 bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]'}
    >
      <div className="flex items-center gap-1 pb-3">
        <RetourV2 href="/dashboard/parametres" hrefBureau="/dashboard/parametres#horaires" label={t('Ma page')} ariaLabel={t('Retour à Plus')} />
        <div className="min-w-0 flex-1">
          <h1 className={`text-[21px] leading-none ${titre}`}>{t('Horaires')}</h1>
          {!lectureIncomplete && !vide && (
            // Chaque groupe (« Lun–Ven 8h–18h ») reste d'un bloc : la phrase passe à la
            // ligne entre deux groupes, jamais au milieu d'une plage.
            <p className={`mt-1.5 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>
              {resumeHoraires(plages, t).split(' · ').map((groupe, i) => (
                <span key={groupe}>{i > 0 && ' · '}<span className="whitespace-nowrap">{groupe}</span></span>
              ))}
            </p>
          )}
        </div>
        {!lectureIncomplete && !vide && !suitGeneral && (
          <button
            type="button"
            onClick={() => ouvrirAjout([])}
            className={`inline-flex h-11 shrink-0 items-center rounded-[var(--v2-radius-bouton)] px-4 text-[14.5px] ${corpsFort} text-white transition-transform active:scale-[.97] motion-reduce:transition-none`}
            style={{ background: 'var(--v2-color-accent)', ...PRESSION }}
          >
            {t('+ Plage')}
          </button>
        )}
      </div>

      {!lectureIncomplete && centres.length > 0 && (
        <div className="mb-3">
          <div role="radiogroup" aria-label={t('Horaires de')} className="flex flex-wrap gap-2">
            {[{ id: null as string | null, libelle: t('Horaires généraux') }, ...centres.map(c => ({ id: c.id as string | null, libelle: c.nom || c.adresse }))].map(choix => {
              const actif = choix.id === portee
              return (
                <button
                  key={choix.id ?? 'general'}
                  type="button"
                  role="radio"
                  aria-checked={actif}
                  onClick={() => setPortee(choix.id)}
                  className={`min-h-11 max-w-full truncate rounded-full border px-4 text-[14px] ${actif ? corpsFort : corps} ${actif ? 'border-transparent text-white' : 'border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-encre)]'}`}
                  style={actif ? { background: 'var(--v2-color-accent)' } : undefined}
                >
                  {choix.libelle}
                </button>
              )
            })}
          </div>
          <p className={`mt-2 text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
            {!centreActif
              ? t('Ces horaires valent pour vos déplacements à domicile et pour tout centre qui n’a pas les siens.')
              : suitGeneral
                ? t('Ce centre suit vos horaires généraux. Réglez-lui des horaires à part si ses jours ou ses heures sont différents.')
                : t('Horaires propres à ce centre : seuls ces jours et ces heures sont proposés quand le client choisit ce centre.')}
          </p>
          {centreActif && suitGeneral && generales.length > 0 && (
            <button
              type="button"
              onClick={reglerCentre}
              disabled={copieEnCours}
              className={`${BOUTON} mt-3 w-full border border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-encre)] disabled:opacity-60`}
              style={PRESSION}
            >
              {copieEnCours ? t('Copie…') : t('Régler des horaires propres à ce centre')}
            </button>
          )}
          {centreActif && !suitGeneral && (
            <button
              type="button"
              onClick={() => { setRetourErreur(null); setRetourOuvert(true) }}
              className={`mt-2 min-h-11 text-[14px] underline underline-offset-2 ${corpsFort} text-[color:var(--v2-color-encre)]`}
            >
              {t('Revenir aux horaires généraux')}
            </button>
          )}
        </div>
      )}

      {lectureIncomplete ? (
        <div className="mt-4 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] px-4 py-4">
          <Constat ton="ambre" role="status">
            {t('Vos horaires ou vos congés n’ont pas pu être lus. Rien n’a été modifié. Rechargez la page avant d’y toucher : un écran vide ici ne veut pas dire que vous n’avez rien réglé.')}
          </Constat>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className={`${BOUTON} mt-4 w-full border border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-encre)]`}
            style={PRESSION}
          >
            {t('Recharger la page')}
          </button>
        </div>
      ) : (
        <>
          {banniere && <div className="mb-3 mt-1"><Constat ton="rouge" role="alert">{banniere}</Constat></div>}

          <div data-visite-cible="horaires">
          {vide ? (
            <>
              <div className="mt-1"><Constat ton="ambre" role="status">{t('Aucun créneau n’est réservable pour l’instant.')}</Constat></div>
              <HorairesEtatVideV2 onModele={creerDepuisModele} onAutre={() => ouvrirAjout([])} />
            </>
          ) : grandEcran ? (
            // Ordinateur : la semaine d'un coup d'œil, une case cliquable par jour.
            <ul className="grid grid-cols-7 gap-2.5">
              {JOURS_AFFICHES.map(jour => {
                const duJour = plagesDuJour(plages, jour)
                const ouvert = duJour.length > 0
                return (
                  <li key={jour}>
                    <button
                      type="button"
                      onClick={() => setFeuille({ quoi: 'jour', jour })}
                      disabled={suitGeneral}
                      className={`flex h-full min-h-[132px] w-full flex-col items-center rounded-[14px] border px-2 py-4 text-center transition-colors enabled:hover:border-[color:var(--v2-color-accent)] disabled:cursor-default ${ouvert ? 'border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)]' : 'border-transparent bg-[color:var(--v2-filet)]'}`}
                    >
                      <span className={`text-[15px] ${nom}`}>{t(NOMS_JOURS[jour])}</span>
                      <span className="flex flex-1 flex-col justify-center gap-1 py-2">
                        {ouvert
                          ? duJour.map(pl => <span key={pl.id} className={`text-[14.5px] tabular-nums ${corps}`}>{libellePlage(pl)}</span>)
                          : <span className={`text-[14px] ${corps} text-[color:var(--v2-color-gris)]`}>{t(FERME)}</span>}
                      </span>
                      {!suitGeneral && <span className={`text-[13px] ${corpsFort} text-[color:var(--v2-color-accent)]`}>{t('Modifier')}</span>}
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <CarteListe>
              <ul className="divide-y divide-[color:var(--v2-filet)]">
                {JOURS_AFFICHES.map(jour => {
                  const texte = libelleJour(plages, jour, t)
                  return (
                    <li key={jour}>
                      <button
                        type="button"
                        onClick={() => setFeuille({ quoi: 'jour', jour })}
                        disabled={suitGeneral}
                        className="flex min-h-[52px] w-full items-center gap-3 py-2.5 text-left disabled:cursor-default"
                      >
                        <span className={`w-[92px] shrink-0 text-[15.5px] ${nom}`}>{t(NOMS_JOURS[jour])}</span>
                        <span
                          className={`min-w-0 flex-1 text-[14.5px] tabular-nums ${texte === t(FERME) ? `${corps} text-[color:var(--v2-color-gris)]` : corpsFort}`}
                        >
                          {texte}
                        </span>
                        {!suitGeneral && <Chevron />}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </CarteListe>
          )}
          </div>

          <div className={grandEcran ? 'mt-5 grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] items-stretch gap-5 [&>section]:!mt-0 [&>section]:flex [&>section]:flex-col [&>section>div:first-child]:flex-1' : undefined}>
          <section aria-label={t('Réservation le jour même')} className="mt-[26px]">
            <CarteListe>
              <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1 py-3">
                  <p className={`text-[15.5px] ${nom}`}>{t('Réservation le jour même')}</p>
                  <p className={`mt-0.5 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
                    {jourMeme
                      ? t('Vos clients peuvent réserver pour aujourd’hui. Le premier créneau tient compte du temps de route depuis votre position.')
                      : t('Vos clients réservent à partir de demain.')}
                  </p>
                </div>
                <Interrupteur
                  actif={jourMeme}
                  enCours={jourMemeEnCours}
                  libelle={t('Les clients peuvent réserver le jour même')}
                  onClick={basculerJourMeme}
                />
              </div>
            </CarteListe>
            {jourMeme && !adresseDepart && (
              <div className="mt-2">
                <Constat ton="ambre" role="status">
                  {t('Sans adresse de départ, le trajet n’est vérifié que si vous avez déjà un rendez-vous dans la journée.')}
                </Constat>
              </div>
            )}
            {jourMemeErreur && <div className="mt-2"><Constat ton="rouge" role="alert">{jourMemeErreur}</Constat></div>}
          </section>

          {/* Fuseau horaire, déduit tout seul de l'adresse puis du téléphone
              (lib/fuseaux.ts). Montré seulement hors de l'heure de Paris : pour
              presque tous les laveurs, rien ne change à l'écran. */}
          {fuseau !== FUSEAU && (
            <section aria-label={t('Fuseau horaire')} className="mt-[26px]">
              <CarteListe>
                <div className="py-3">
                  <p className={`text-[15.5px] ${nom}`}>{t('Fuseau horaire')}</p>
                  <p suppressHydrationWarning className={`mt-0.5 text-[15px] ${corpsFort} text-[color:var(--v2-color-encre)] tabular-nums`}>
                    {t('{lieu} : il est {heure}.', { lieu: t(libelleFuseau(fuseau)), heure: formatHeure(new Date(), fuseau) })}
                  </p>
                  <p className={`mt-1 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
                    {t('Vos horaires, vos rappels et vos créneaux suivent l’heure de ce lieu.')}
                  </p>
                  <p className={`mt-1 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>
                    {t('Trouvé grâce à l’adresse de départ et au numéro de votre profil.')}
                  </p>
                </div>
              </CarteListe>
            </section>
          )}

          {/* Les congés restent gérables même sans aucune plage : un laveur qui
              n'a pas encore réglé sa semaine peut déjà bloquer une période. */}
          <section aria-label={t('Congés')} className="mt-[26px]">
            <CarteListe>
              <div className="py-3.5">
                {conges.length > 0 ? (
                  <CongesAVenir conges={conges} teamSize={teamSize} estComplet={isFullyUnavailable} onOuvrir={setDelModal} />
                ) : (
                  <>
                    <h2 className={`text-[15px] ${corpsFort}`}>{t('Congés à venir')}</h2>
                    <p className={`mt-1 text-[14px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Aucun pour l’instant.')}</p>
                  </>
                )}
              </div>
              <Ligne label={t('+ Bloquer une période')} onClick={() => openAddModal(new Date())} chevron={false} />
            </CarteListe>
          </section>
          </div>
        </>
      )}

      {feuille?.quoi === 'jour' && (
        <FeuilleJourV2
          jour={feuille.jour}
          plages={plages}
          onAjouter={() => ouvrirAjout([feuille.jour])}
          onRetirer={demanderRetrait}
          // Sous une confirmation, Échap et la poignée ne ferment que la confirmation.
          onClose={retrait ? () => {} : fermerFeuille}
        />
      )}
      {feuille?.quoi === 'ajout' && (
        <FeuillePlageV2
          joursInitiaux={feuille.jours}
          plages={plages}
          onAjouter={ajouterDepuisFeuille}
          onClose={fermerFeuille}
        />
      )}

      {retourOuvert && (
        <ConfirmationSuppression
          titre={t('Revenir aux horaires généraux ?')}
          texte={t('Les horaires de ce centre sont retirés : il suit de nouveau vos horaires généraux.')}
          remarque={t('Les rendez-vous déjà pris ne sont pas touchés.')}
          enCours={retourEnCours}
          erreur={retourErreur}
          libelleAction={t('Revenir')}
          libelleEnCours={t('Retour…')}
          onConfirmer={revenirAuxGeneraux}
          onClose={() => setRetourOuvert(false)}
        />
      )}

      {retrait && (
        <ConfirmationSuppression
          titre={t('Retirer {libellePlage} le {v1} ?', { libellePlage: libellePlage(retrait), v1: t(NOMS_JOURS[retrait.day_of_week]).toLowerCase() })}
          texte={t('Ce jour-là, plus de créneaux sur cette plage.')}
          remarque={t('Les rendez-vous déjà pris ne sont pas touchés.')}
          enCours={retraitEnCours}
          erreur={retraitErreur}
          libelleAction="Retirer"
          libelleEnCours="Retrait…"
          onConfirmer={confirmerRetrait}
          onClose={() => setRetrait(null)}
        />
      )}

      {addModal && (
        <FeuilleAjoutConge
          form={addModal}
          setForm={setAddModal}
          teamSize={teamSize}
          saving={uSaving}
          erreur={uErreur}
          onSave={saveUnavail}
          onClose={() => setAddModal(null)}
        />
      )}

      {delModal && (
        <FeuilleSuppressionConge
          conge={delModal}
          teamSize={teamSize}
          complet={isFullyUnavailable(delModal)}
          saving={uSaving}
          onDelete={deleteUnavail}
          onClose={() => setDelModal(null)}
        />
      )}
    </div>
  )

  if (!grandEcran) return contenu

  const resumeHorairesActuel = generales.length === 0 ? undefined : resumeHoraires(generales, t)

  return (
    <div className="flex flex-col gap-5">
      <div className="w-full">
        <ListeReglagesV2 {...liste} resumeHoraires={resumeHorairesActuel} selection="horaires" />
      </div>
      <div className={`min-w-0 flex-1 ${fondMasque ? FOND_MASQUE : ''}`}>{contenu}</div>
    </div>
  )
}
