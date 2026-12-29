'use client'

import { COLONNES } from '@/components/dashboard/FeuilleV2'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronRight, Copy, Check, Plus, AlertTriangle, Clock, Megaphone } from 'lucide-react'
import { Repliable } from '@/components/dashboard/PrestationsUiV2'
import { Feuille, BOUTON } from '@/components/dashboard/FeuilleV2'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import { formatEuros } from '@/lib/plan'
import {
  PLATEFORMES, FORMATS, labelPlateforme, estEnCours, lienCampagne, lienCreation,
  inventaireFormats, synthese, joursDepuisBudget, budgetAVerifier, SEUIL_FIABILITE,
  type BilanCreation, type CampagneAffichee, type Format, type Plateforme,
} from '@/lib/campagne'
import RetourV2 from '@/components/dashboard/RetourV2'
import { useT , useLocale } from '@/components/i18n/I18nProvider'
import { trans } from '@/lib/i18n/trans'
import { police, corps, corpsFort, nom, titre } from '@/components/dashboard/typographieV2'

// « Publicités » — l'écran de l'application installée (v2).
//
// Même matière que l'onglet du CRM côté site : les mêmes fonctions de calcul,
// les mêmes règles, les mêmes chiffres. Seule la présentation change, parce que
// la direction artistique de la refonte n'est pas celle du site — fond papier,
// surfaces blanches, filets à 6 %, Archivo, et des listes plutôt que des
// grilles.
//
// Ce que la v2 impose et qui change vraiment la mise en page :
//  · pas de tableau à quatre colonnes — à 390 px de large, une ligne par
//    chiffre se lit, quatre colonnes se déchiffrent ;
//  · les formulaires vivent en feuilles glissantes, pas en blocs qui poussent
//    le contenu vers le bas ;
//  · un seul niveau de repli, celui des vidéos, parce que c'est la seule chose
//    qu'on ne regarde pas à chaque visite.
//
// L'écran se range dans « Automatismes », avec les avis et les relances : ce
// sont les trois choses qui travaillent pendant que le laveur lave.
//
// PASSE BUREAU (2026-10-06) : comme MessagesAutomatiquesV2.tsx, ce composant sert aussi
// le grand écran — même contenu, même logique
// (`lib/campagne.ts`), présentation pilotée par `useGrandEcran()` : plus de plafond mobile, les
// campagnes en deux colonnes plutôt qu'empilées (maquette, écran 33), et le bouton d'ajout
// rejoint l'en-tête plutôt que de flotter en bas à droite — en grand écran il n'y a plus de
// pouce à ménager, et un bouton flottant se serait superposé au bouton WhatsApp du châssis.

const CHAMP = `h-11 w-full rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-3 text-[15px] ${corps} text-[color:var(--v2-color-encre)] outline-none focus:border-[color:var(--v2-color-accent)]`
const ETIQUETTE = `mb-1.5 block text-[13px] ${corpsFort} text-[color:var(--v2-color-gris)]`

function jourCourt(iso: string, loc = 'fr-FR'): string {
  const d = new Date(`${iso}T12:00:00Z`)
  const j = d.getUTCDate()
  const m = d.toLocaleDateString(loc, { month: 'short', timeZone: 'UTC' })
  return `${j === 1 ? '1er' : j} ${m}`
}

const pourcent = (v: number | null) => (v === null ? '—' : `${v.toFixed(1).replace('.', ',')} %`)
const multiple = (v: number | null) => (v === null ? '—' : `× ${v.toFixed(1).replace('.', ',')}`)

/** Vert au-dessus de 1, rouge en dessous — mais seulement quand il y a eu au
 *  moins un client. Un « × 0,0 » rouge sur une campagne lancée avant-hier la
 *  condamne avant qu'elle ait eu le temps d'exister. */
function couleurRetour(retour: number | null, reservations: number): string | undefined {
  if (retour === null || reservations === 0) return undefined
  return retour >= 1 ? 'var(--v2-color-vert)' : 'var(--v2-color-rouge)'
}

function Carte({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)]">
      {children}
    </div>
  )
}

/** Une mesure, sur une ligne : l'intitulé à gauche, le chiffre à droite.
 *
 *  En ligne et pas en colonnes : à la largeur d'un téléphone, quatre colonnes
 *  coupent « Transformation » en trois morceaux. Une liste se lit d'une
 *  traite, et l'œil compare les chiffres alignés à droite. */
function Mesure({ label, valeur, aide, couleur, pale }: {
  label: string
  valeur: string
  aide?: string
  couleur?: string
  pale?: boolean
}) {
  return (
    <div className="flex min-h-11 items-baseline gap-3 py-1.5">
      <span className={`text-[14px] ${corps} text-[color:var(--v2-color-gris)]`}>{label}</span>
      <span className="ml-auto text-right">
        <span
          className={`text-[17px] ${pale ? corps : corpsFort}`}
          style={{ color: couleur ?? (pale ? 'var(--v2-color-gris)' : 'var(--v2-color-encre)') }}
        >
          {valeur}
        </span>
        {aide && (
          <span className={`block text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{aide}</span>
        )}
      </span>
    </div>
  )
}

function LienCopiable({ lien }: { lien: string }) {
  const t = useT()
  const [copie, setCopie] = useState(false)
  return (
    <button
      type="button"
      onClick={() => { navigator.clipboard.writeText(lien); setCopie(true); setTimeout(() => setCopie(false), 1500) }}
      className="flex min-h-11 w-full items-center gap-2 text-left transition-transform active:scale-[.99]"
      style={{ transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
    >
      <span className={`min-w-0 flex-1 truncate text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{lien}</span>
      <span className={`inline-flex shrink-0 items-center gap-1 text-[13px] ${corpsFort} text-[color:var(--v2-color-accent)]`}>
        {copie ? <Check size={14} strokeWidth={2.5} /> : <Copy size={14} strokeWidth={2} />}
        {copie ? t('Copié') : t('Copier')}
      </span>
    </button>
  )
}

// ── Une vidéo ───────────────────────────────────────────────────────────────

function Video({ b, rang, lien }: { b: BilanCreation; rang: number; lien: string }) {
  const t = useT()
  const meilleure = rang === 1 && b.reservations > 0
  const part = b.partReservations ?? 0

  return (
    <li className="border-t border-[color:var(--v2-filet)] py-3 first:border-t-0">
      <div className="flex items-center gap-2">
        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--v2-radius-pilule)] text-[12px] ${corpsFort}`}
          style={meilleure
            ? { background: 'var(--v2-color-vert)', color: 'var(--v2-color-surface)' }
            : { background: 'var(--v2-filet-fort)', color: 'var(--v2-color-gris)' }}
        >
          {rang}
        </span>
        <span className={`min-w-0 flex-1 truncate text-[15px] ${nom}`}>{b.creation.nom}</span>
        {meilleure && (
          <span
            className={`shrink-0 rounded-[var(--v2-radius-pilule)] px-2 py-0.5 text-[11px] ${corpsFort}`}
            style={{ background: 'var(--v2-color-vert)', color: 'var(--v2-color-surface)' }}
          >
            {t('Meilleure')}
          </span>
        )}
      </div>

      <div className="mt-1 pl-8">
        <Mesure label={t('Visites')} valeur={String(b.visites)} />
        <Mesure label={t('Clients')} valeur={String(b.reservations)} />
        {/* Sous le seuil, le taux ne s'affiche pas : 1 client sur 3 visites
            donne 33 % et ressemble à un succès, alors que c'est du hasard.
            L'afficher ferait couper la bonne vidéo. */}
        <Mesure
          label={t('Transformation')}
          valeur={b.fiable ? pourcent(b.tauxConversion) : t('Peu de données')}
          aide={b.fiable ? undefined : t('dès {SEUIL_FIABILITE} visites', { SEUIL_FIABILITE })}
          pale={!b.fiable}
        />
        <Mesure
          label={t('Encaissé')}
          valeur={`${formatEuros(b.chiffreAffaires)} €`}
          aide={b.coutParReservation === null
            ? undefined
            : t('{formatEuros} € par client', { formatEuros: formatEuros(Math.round(b.coutParReservation * 100) / 100) })}
        />

        {b.partReservations !== null && (
          <div className="mt-2">
            <div className="h-1.5 overflow-hidden rounded-[var(--v2-radius-pilule)]" style={{ background: 'var(--v2-filet-fort)' }}>
              <div
                className="h-full rounded-[var(--v2-radius-pilule)]"
                style={{
                  width: `${Math.min(100, part)}%`,
                  background: meilleure ? 'var(--v2-color-vert)' : 'var(--v2-color-accent)',
                  transitionDuration: 'var(--v2-duration-press)',
                }}
              />
            </div>
            <p className={`mt-1 text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('{pourcent} des clients de la campagne', { pourcent: pourcent(b.partReservations) })}</p>
          </div>
        )}

        <div className="mt-1">
          <LienCopiable lien={lien} />
        </div>
      </div>
    </li>
  )
}

// ── Les feuilles ────────────────────────────────────────────────────────────

function FeuilleCampagne({ campagne, onClose, onFait }: {
  /** `null` = création. Sinon, modification de celle-ci. */
  campagne: CampagneAffichee | null
  onClose: () => void
  onFait: () => void
}) {
  const t = useT()
  const [nomChamp, setNomChamp] = useState(campagne?.nom ?? '')
  const [plateforme, setPlateforme] = useState<Plateforme>(campagne?.plateforme ?? 'meta')
  const [budget, setBudget] = useState(campagne ? String(campagne.budget) : '')
  const [debut, setDebut] = useState(campagne?.debut ?? new Date().toLocaleDateString('en-CA'))
  const [fin, setFin] = useState(campagne?.fin ?? '')
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)

  async function enregistrer() {
    setErreur(null)
    setEnCours(true)
    const res = await fetch(campagne ? `/api/campagnes/${campagne.id}` : '/api/campagnes', {
      method: campagne ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nom: nomChamp, plateforme, budget, debut, fin: fin || null }),
    })
    setEnCours(false)
    if (!res.ok) {
      const corpsRep = await res.json().catch(() => ({}))
      setErreur(corpsRep.error ?? t('Impossible d’enregistrer'))
      return
    }
    onFait()
  }

  return (
    <Feuille
      titre={campagne ? t('Modifier la campagne') : t('Nouvelle campagne')}
      onClose={onClose}
      verrou="campagnes"
      deuxColonnes
      pied={
        <button
          onClick={enregistrer}
          disabled={enCours || !nomChamp.trim()}
          className={`${BOUTON} w-full`}
          style={{ background: 'var(--v2-color-encre)', color: 'var(--v2-color-surface)' }}
        >
          {enCours ? t('Enregistrement…') : campagne ? t('Enregistrer') : t('Créer la campagne')}
        </button>
      }
    >
      <div className="space-y-4 pb-2">
        {erreur && (
          <p className={`text-[13px] ${corps}`} style={{ color: 'var(--v2-color-rouge)' }}>{erreur}</p>
        )}

        <div className={`space-y-4 min-[880px]:space-y-0 ${COLONNES}`}>
        <div className="space-y-4">
        <div>
          <label className={ETIQUETTE} htmlFor="v2-camp-nom">{t('Nom')}</label>
          <input id="v2-camp-nom" className={CHAMP} value={nomChamp} maxLength={120}
            onChange={e => setNomChamp(e.target.value)} placeholder={t('Pub Rentrée')} />
        </div>

        {!campagne && (
          <div>
            <label className={ETIQUETTE} htmlFor="v2-camp-plateforme">{t('Plateforme')}</label>
            <select id="v2-camp-plateforme" className={CHAMP} value={plateforme}
              onChange={e => setPlateforme(e.target.value as Plateforme)}>
              {PLATEFORMES.map(p => <option key={p.cle} value={p.cle}>{p.label}</option>)}
            </select>
          </div>
        )}

        <div>
          <label className={ETIQUETTE} htmlFor="v2-camp-budget">{t('Budget dépensé à ce jour (€)')}</label>
          <input id="v2-camp-budget" className={CHAMP} value={budget} inputMode="decimal"
            onChange={e => setBudget(e.target.value)} placeholder="80" />
          <p className={`mt-1.5 text-[12.5px] leading-relaxed ${corps} text-[color:var(--v2-color-gris)]`}>
            {t('Le montant TOTAL dépensé depuis le début. Recopiez-le depuis votre gestionnaire de publicités : c’est lui qui sert à calculer ce que chaque client vous a coûté. WashBoard ne va pas le chercher tout seul.')}
          </p>
        </div>

        </div>
        <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={ETIQUETTE} htmlFor="v2-camp-debut">{t('Début')}</label>
            <input id="v2-camp-debut" type="date" className={CHAMP} value={debut}
              onChange={e => setDebut(e.target.value)} />
          </div>
          <div>
            <label className={ETIQUETTE} htmlFor="v2-camp-fin">{t('Fin')}</label>
            <input id="v2-camp-fin" type="date" className={CHAMP} value={fin}
              onChange={e => setFin(e.target.value)} />
          </div>
        </div>

        {/* Vider la date remet la campagne en durée indéterminée — l'état
            normal d'une publicité qu'on laisse tourner, et qu'on ne devine pas
            en regardant un champ date. */}
        <button
          type="button"
          onClick={() => setFin('')}
          disabled={!fin}
          className={`text-[13px] ${corpsFort} text-[color:var(--v2-color-accent)] disabled:opacity-40`}
        >
          {t('Sans fin prévue')}
        </button>

        <p
          className={`rounded-[var(--v2-radius-bouton)] px-3 py-2.5 text-[12.5px] leading-relaxed ${corps}`}
          style={{ background: 'var(--v2-color-fond)', color: 'var(--v2-color-gris)' }}
        >
          <span className={corpsFort} style={{ color: 'var(--v2-color-encre)' }}>{t('Vos liens ne changent jamais.')}</span>{' '}
          {t('Rallonger la campagne ou corriger le budget ne touche pas à l’adresse déjà en ligne dans votre publicité : l’algorithme de la plateforme ne repart pas de zéro.')}
        </p>
        </div>
        </div>
      </div>
    </Feuille>
  )
}

function FeuilleVideo({ campagneId, onClose, onFait }: {
  campagneId: string
  onClose: () => void
  onFait: () => void
}) {
  const t = useT()
  const [nomChamp, setNomChamp] = useState('')
  const [format, setFormat] = useState<Format>('video')
  const [budget, setBudget] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)

  async function ajouter() {
    setErreur(null)
    setEnCours(true)
    const res = await fetch(`/api/campagnes/${campagneId}/creations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nom: nomChamp, format, budget: budget || null }),
    })
    setEnCours(false)
    if (!res.ok) {
      const corpsRep = await res.json().catch(() => ({}))
      setErreur(corpsRep.error ?? t('Impossible d’ajouter cette vidéo'))
      return
    }
    onFait()
  }

  return (
    <Feuille
      titre={t('Ajouter une vidéo')}
      sousTitre={t('Un lien par vidéo, pour savoir laquelle marche')}
      onClose={onClose}
      verrou="campagnes"
      pied={
        <button
          onClick={ajouter}
          disabled={enCours || !nomChamp.trim()}
          className={`${BOUTON} w-full`}
          style={{ background: 'var(--v2-color-encre)', color: 'var(--v2-color-surface)' }}
        >
          {enCours ? t('Ajout…') : t('Ajouter')}
        </button>
      }
    >
      <div className="space-y-4 pb-2">
        {erreur && (
          <p className={`text-[13px] ${corps}`} style={{ color: 'var(--v2-color-rouge)' }}>{erreur}</p>
        )}

        <div>
          <label className={ETIQUETTE} htmlFor="v2-crea-nom">{t('Nom de la vidéo')}</label>
          <input id="v2-crea-nom" className={CHAMP} value={nomChamp} maxLength={120}
            onChange={e => setNomChamp(e.target.value)} placeholder={t('Avant/après Clio')} />
        </div>

        <div>
          <label className={ETIQUETTE} htmlFor="v2-crea-format">{t('Format')}</label>
          <select id="v2-crea-format" className={CHAMP} value={format}
            onChange={e => setFormat(e.target.value as Format)}>
            {FORMATS.map(f => <option key={f.cle} value={f.cle}>{f.label}</option>)}
          </select>
        </div>

        <div>
          <label className={ETIQUETTE} htmlFor="v2-crea-budget">{t('Budget de cette vidéo (€)')}</label>
          <input id="v2-crea-budget" className={CHAMP} value={budget} inputMode="decimal"
            onChange={e => setBudget(e.target.value)} placeholder={t('Laissez vide si vous ne savez pas')} />
          <p className={`mt-1.5 text-[12.5px] leading-relaxed ${corps} text-[color:var(--v2-color-gris)]`}>
            {t('Meta répartit souvent le budget tout seul entre vos vidéos : dans ce cas, laissez vide. Les visites et les clients seront comptés quand même, seul le coût par client restera inconnu.')}
          </p>
        </div>
      </div>
    </Feuille>
  )
}

// ── Une campagne ────────────────────────────────────────────────────────────

function CarteCampagne({ c, baseUrl, onRafraichir, onModifier }: {
  c: CampagneAffichee
  baseUrl: string
  onRafraichir: () => void
  onModifier: () => void
}) {
  const loc = useLocale()
  const t = useT()
  const [ouvert, setOuvert] = useState(false)
  const [ajout, setAjout] = useState(false)
  const aujourdHui = new Date().toLocaleDateString('en-CA')
  const active = estEnCours(c, aujourdHui)
  const b = c.bilan
  const couleur = couleurRetour(b.retour, b.reservations)
  const mesurable = b.retour !== null && b.reservations > 0
  const jours = joursDepuisBudget(c)
  const aVerifier = budgetAVerifier(c, aujourdHui)

  return (
    <Carte>
      <div className="px-4 pt-4">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className={`truncate text-[17px] ${nom}`}>{c.nom}</p>
            <p className={`mt-0.5 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('{labelPlateforme} · du {jourCourt}{v2}{v3}', { labelPlateforme: labelPlateforme(c.plateforme), jourCourt: jourCourt(c.debut, loc), v2: c.fin ? ` au ${jourCourt(c.fin, loc)}` : t(', sans fin prévue'), v3: c.creations.length > 0 && ` · ${inventaireFormats(c.creations.map(x => x.creation))}` })}</p>
          </div>
          <span
            className={`shrink-0 rounded-[var(--v2-radius-pilule)] px-2 py-1 text-[11px] ${corpsFort}`}
            style={active
              ? { background: 'color-mix(in srgb, var(--v2-color-vert) 12%, transparent)', color: 'var(--v2-color-vert)' }
              : { background: 'var(--v2-filet-fort)', color: 'var(--v2-color-gris)' }}
          >
            {active ? t('En cours') : t('Terminée')}
          </span>
        </div>

        <div className="mt-2">
          <Mesure label={t('Dépensé')} valeur={`${formatEuros(c.budget)} €`} />
          <Mesure label={t('Encaissé')} valeur={`${formatEuros(b.chiffreAffaires)} €`} />
          <Mesure
            label={t('Retour')}
            valeur={mesurable ? multiple(b.retour) : '—'}
            couleur={couleur}
            aide={b.coutParReservation === null
              ? undefined
              : t('{formatEuros} € par client', { formatEuros: formatEuros(Math.round(b.coutParReservation * 100) / 100) })}
          />
          <Mesure label={t('Visites')} valeur={String(b.visites)} />
          <Mesure label={t('Clients')} valeur={String(b.reservations)} />
        </div>

        {/* Un budget figé sur une campagne qui tourne encore rend le retour
            FAUX dans le sens dangereux : les clients continuent de s'ajouter
            pendant que la dépense reste à sa valeur du premier jour, donc le
            multiple monte tout seul. */}
        {aVerifier && (
          <button
            type="button"
            onClick={onModifier}
            className="mt-2 flex w-full items-start gap-2 rounded-[var(--v2-radius-bouton)] px-3 py-2.5 text-left"
            style={{ background: 'color-mix(in srgb, var(--v2-color-ambre) 10%, transparent)' }}
          >
            <AlertTriangle size={14} strokeWidth={2.5} className="mt-0.5 shrink-0" style={{ color: 'var(--v2-color-ambre)' }} />
            <span className={`text-[12.5px] leading-relaxed ${corps}`} style={{ color: 'var(--v2-color-ambre)' }}>{trans(t, 'Ce budget date de {e0} jours et la campagne tourne toujours. Tant qu’il n’est pas actualisé, le retour affiché monte tout seul.{e1}{e2}', { e0: jours, e1: ' ', e2: <span className={corpsFort}>{t('Mettre à jour')}</span> })}</span>
          </button>
        )}

        {b.reservations > 0 && (
          <p className={`mt-2 text-[14px] leading-relaxed ${corps}`}>{trans(t, '{e0} € dépensés, {e1} réservés.', { e0: formatEuros(c.budget), e1: <span className={corpsFort}>{t('{formatEuros} € de lavages', { formatEuros: formatEuros(b.chiffreAffaires) })}</span> })}</p>
        )}
      </div>

      <div className="px-4">
        <Repliable
          id={`videos-${c.id}`}
          titre={c.creations.length === 0 ? t('Suivre chaque vidéo') : t('Vos vidéos')}
          resume={c.creations.length === 0 ? 'aucune' : `${c.creations.length}`}
          ouvert={ouvert}
          onBascule={() => setOuvert(o => !o)}
        >
          {c.creations.length === 0 ? (
            <p className={`text-[13px] leading-relaxed ${corps} text-[color:var(--v2-color-gris)]`}>
              {t('Une campagne qui diffuse trois vidéos ne vous donne qu’une moyenne. Déclarez-les ici, collez le lien de chacune sous la vidéo correspondante, et vous verrez laquelle amène vos clients — au lieu de couper les trois ensemble.')}
            </p>
          ) : (
            <ul>
              {c.creations.map((x, i) => (
                <Video
                  key={x.creation.id}
                  b={x}
                  rang={i + 1}
                  lien={lienCreation(baseUrl, c.cle, x.creation.cle, c.plateforme)}
                />
              ))}
            </ul>
          )}

          {/* Ce que les vidéos n'expliquent pas. Affiché plutôt que caché :
              une somme qui ne fait pas le total détruit la confiance dans
              tout l'écran. */}
          {c.creations.length > 0 && c.reste.visites > 0 && (
            <p className={`mt-3 text-[12px] leading-relaxed ${corps} text-[color:var(--v2-color-gris)]`}>{t('{visites} visite{v1}{v2}{v3}sans vidéo identifiée — arrivées par le lien de la campagne.', { visites: c.reste.visites, v1: c.reste.visites > 1 ? 's' : '', v2: c.reste.reservations > 0 && t(' et {reservations} client{v1}', { reservations: c.reste.reservations, v1: c.reste.reservations > 1 ? 's' : '' }), v3: ' ' })}</p>
          )}

          <button
            type="button"
            onClick={() => setAjout(true)}
            className={`mt-3 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[var(--v2-radius-bouton)] border border-dashed border-[color:var(--v2-filet-fort)] text-[14px] ${corpsFort} text-[color:var(--v2-color-accent)]`}
          >
            <Plus size={15} strokeWidth={2.5} />
            {t('Ajouter une vidéo')}
          </button>

          <div className="mt-3 border-t border-[color:var(--v2-filet)] pt-2">
            <p className={`text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>
              {t('Lien de la campagne entière')}
            </p>
            <LienCopiable lien={lienCampagne(baseUrl, c.cle, c.plateforme)} />
          </div>
        </Repliable>
      </div>

      {ajout && (
        <FeuilleVideo
          campagneId={c.id}
          onClose={() => setAjout(false)}
          onFait={() => { setAjout(false); onRafraichir() }}
        />
      )}
    </Carte>
  )
}

// ── L'écran ─────────────────────────────────────────────────────────────────

export type PublicitesProps = {
  campagnes: CampagneAffichee[]
  baseUrl: string
  /** Vrai quand la base n'a pas encore les tables : le suivi n'est pas en
   *  service, et l'écran le dit au lieu d'offrir un formulaire qui échouerait. */
  indisponible?: boolean
}

export default function PublicitesV2({ campagnes, baseUrl, indisponible }: PublicitesProps) {
  const t = useT()
  const router = useRouter()
  const grandEcran = useGrandEcran()
  const [feuille, setFeuille] = useState<{ quoi: 'creer' } | { quoi: 'modifier'; c: CampagneAffichee } | null>(null)

  const totaux = useMemo(
    () => synthese(campagnes.map(c => c.bilan), campagnes.map(c => c.budget)),
    [campagnes],
  )
  const couleur = couleurRetour(totaux.retour, totaux.reservations)

  const sousTitre = indisponible
    ? t('Pas encore activé')
    : campagnes.length === 0
      ? t('Aucune campagne')
      : t('{length} campagne{v1} · {formatEuros} € dépensés', { length: campagnes.length, v1: campagnes.length > 1 ? 's' : '', formatEuros: formatEuros(totaux.budget) })

  return (
    <div
      className={`${grandEcran ? '' : 'mx-auto -mx-3 -mt-6 max-w-3xl px-3 pt-3 sm:-mx-4 sm:px-4'} bg-[color:var(--v2-color-fond)] pb-6 text-[color:var(--v2-color-encre)] ${police}`}
      // Le bouton flottant dépasse la barre du bas de 68 px : sans cette
      // marge, il recouvrirait la dernière carte, qu'aucun défilement ne
      // permettrait alors de dégager. En grand écran, ce bouton n'existe plus
      // (voir plus bas, le bouton d'en-tête le remplace) : rien à réserver.
      style={!indisponible && !grandEcran ? { paddingBottom: 'calc(5rem + env(safe-area-inset-bottom, 0px))' } : undefined}
    >
      <div className="flex items-center gap-1 pb-3">
        <RetourV2 href="/dashboard/clients" label={t('Clients')} ariaLabel={t('Retour à Clients')} />
        <div className="min-w-0 flex-1">
          <h1 className={`text-[21px] leading-none ${titre}`}>{t('Publicités')}</h1>
          <p className={`mt-1.5 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{sousTitre}</p>
        </div>
        {/* Bouton d'ajout d'en-tête (maquette, écran 33) : seulement en grand écran, et
            seulement s'il y a déjà une campagne à côté de laquelle se montrer — l'écran vide a
            déjà sa propre invitation (plus bas), deux boutons « créer » feraient deux héros sur
            le même écran. */}
        {grandEcran && !indisponible && campagnes.length > 0 && (
          <button
            type="button"
            onClick={() => setFeuille({ quoi: 'creer' })}
            className={`${BOUTON} shrink-0 gap-1.5`}
            style={{ background: 'var(--v2-color-accent)', color: 'var(--v2-color-sur-accent)' }}
          >
            <Plus size={16} strokeWidth={2.5} aria-hidden />
            {t('Nouvelle campagne')}
          </button>
        )}
      </div>

      {indisponible ? (
        <Carte>
          <div className="flex items-start gap-3 p-4">
            <span
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--v2-radius-bouton)]"
              style={{ background: 'color-mix(in srgb, var(--v2-color-ambre) 12%, transparent)', color: 'var(--v2-color-ambre)' }}
            >
              <Clock size={16} strokeWidth={2.5} />
            </span>
            <div className="min-w-0">
              <p className={`text-[15px] ${nom}`}>{t('Le suivi des publicités n’est pas encore activé')}</p>
              <p className={`mt-1 text-[13.5px] leading-relaxed ${corps} text-[color:var(--v2-color-gris)]`}>
                {t('Rien n’est cassé de votre côté. Vos visites et vos réservations continuent d’être enregistrées normalement.')}
              </p>
            </div>
          </div>
        </Carte>
      ) : (
        <div className="space-y-3">
          {campagnes.length > 0 && (
            <Carte>
              <div className="p-4">
                <div className="min-[880px]:grid min-[880px]:grid-cols-4 min-[880px]:gap-x-10">
                <Mesure label={t('Dépensé')} valeur={`${formatEuros(totaux.budget)} €`} />
                <Mesure label={t('Encaissé')} valeur={`${formatEuros(totaux.chiffreAffaires)} €`} />
                <Mesure
                  label={t('Retour')}
                  valeur={totaux.reservations > 0 ? multiple(totaux.retour) : '—'}
                  couleur={couleur}
                />
                <Mesure
                  label={t('Clients')}
                  valeur={String(totaux.reservations)}
                  aide={totaux.coutParReservation === null
                    ? undefined
                    : `${formatEuros(Math.round(totaux.coutParReservation * 100) / 100)} € chacun`}
                />
                </div>
                {totaux.reservations > 0 && totaux.retour !== null && (
                  <p className={`mt-2 border-t border-[color:var(--v2-filet)] pt-3 text-[14px] leading-relaxed ${corps}`}>{trans(t, 'Pour 1 € de publicité, vous avez encaissé{e0}{e1}{e2}de lavages.', { e0: ' ', e1: <span className={corpsFort} style={couleur ? { color: couleur } : undefined}>
                      {formatEuros(Math.round(totaux.retour * 100) / 100)} €
                    </span>, e2: ' ' })}</p>
                )}
              </div>
            </Carte>
          )}

          {campagnes.length > 0 && (
            // Deux colonnes en grand écran (maquette, écran 33) : la place existe, et une
            // seule colonne pleine largeur aurait laissé chaque carte à moitié vide.
            <div className={grandEcran && campagnes.length > 1 ? 'grid grid-cols-2 gap-4' : 'space-y-3'}>
              {campagnes.map(c => (
                <CarteCampagne
                  key={c.id}
                  c={c}
                  baseUrl={baseUrl}
                  onRafraichir={() => router.refresh()}
                  onModifier={() => setFeuille({ quoi: 'modifier', c })}
                />
              ))}
            </div>
          )}

          {/* Écran vide. Pas une carte avec un titre de constat (« Aucune
              campagne »), qui ne dit que ce qui manque : une promesse, au
              milieu de l'espace libre, avec le mégaphone en filigrane. C'est
              le seul endroit de l'application où quelqu'un découvre que cette
              fonction existe — « aucune campagne » ne donne envie de rien. */}
          {campagnes.length === 0 && (
            <div className="relative overflow-hidden px-6 py-14 text-center">
              <Megaphone
                aria-hidden
                size={168}
                strokeWidth={1}
                className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
                style={{ color: 'var(--v2-filet-fort)' }}
              />
              <p className={`relative text-[19px] leading-snug ${nom}`}>
                {t('Avec WashBoard, suivez chaque campagne de pub')}
              </p>
              <p className={`relative mx-auto mt-2 max-w-[18rem] text-[13.5px] leading-relaxed ${corps} text-[color:var(--v2-color-gris)]`}>
                {t('Ce que vous dépensez, ce que ça vous rapporte, et laquelle de vos vidéos amène vraiment des clients.')}
              </p>
              <button
                type="button"
                onClick={() => setFeuille({ quoi: 'creer' })}
                className={`${BOUTON} relative mx-auto mt-5 w-full max-w-[16rem]`}
                style={{ background: 'var(--v2-color-encre)', color: 'var(--v2-color-surface)' }}
              >
                {t('Créer ma première campagne')}
              </button>
            </div>
          )}
          <div className="space-y-3 min-[880px]:grid min-[880px]:grid-cols-[repeat(auto-fit,minmax(320px,1fr))] min-[880px]:gap-4 min-[880px]:space-y-0">
          {campagnes.length > 1 && (
            <Link
              href="/dashboard/clients/publicites/bilan"
              className="flex min-h-14 items-center gap-3 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] px-4 transition-transform active:scale-[.99]"
              style={{ transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
            >
              <span className="min-w-0 flex-1">
                <span className={`block text-[15px] ${nom}`}>{t('Voir le bilan')}</span>
                <span className={`block text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>
                  {t('Tout additionné, vos meilleures vidéos, vos plateformes')}
                </span>
              </span>
              <ChevronRight size={17} strokeWidth={2} aria-hidden className="shrink-0 text-[color:var(--v2-color-gris)]" />
            </Link>
          )}
          {/* Le réglage vit avec ceux de la page de réservation ; c'est ici que le cherche un laveur qui fait de la publicité. */}
          <Link
            href="/dashboard/parametres/apparence"
            className="flex min-h-14 items-center gap-3 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] px-4 transition-transform active:scale-[.99]"
            style={{ transitionDuration: 'var(--v2-duration-press)', transitionTimingFunction: 'var(--v2-ease-out)' }}
          >
            <span className="min-w-0 flex-1">
              <span className={`block text-[15px] ${nom}`}>Meta</span>
              <span className={`block text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('À régler dans « Apparence de ma page »')}</span>
            </span>
            <ChevronRight size={17} strokeWidth={2} aria-hidden className="shrink-0 text-[color:var(--v2-color-gris)]" />
          </Link>
          </div>
        </div>
      )}

      {/* ── Ajouter une campagne, sous le pouce ──────────────────────────────
          En bas à droite et pas dans l'en-tête : sur un téléphone tenu d'une
          main, le haut de l'écran demande de changer de prise. Ce bouton est
          le seul de l'écran qu'on vient chercher exprès — les autres se
          rencontrent en lisant.

          Posé juste au-dessus de la barre du bas, qui occupe 66 px à 14 px du
          bord (voir BarreBasV2), encoche comprise. Un z-index en dessous
          d'elle : s'ils devaient un jour se croiser, c'est la barre qui doit
          gagner, jamais un bouton d'ajout.

          Masqué dès qu'une feuille s'ouvre : elle porte déjà son propre bouton
          de validation au même endroit, et deux ronds superposés sous le
          pouce, c'est un clic sur le mauvais.

          Masqué aussi en grand écran : le bouton d'en-tête le remplace (il n'y a plus de
          pouce à ménager), et un rond fixe aurait flotté par-dessus le bouton WhatsApp du
          châssis bureau, au même coin. */}
      {!indisponible && !feuille && !grandEcran && (
        <button
          type="button"
          onClick={() => setFeuille({ quoi: 'creer' })}
          className={`fixed right-3 z-[14] flex h-14 items-center gap-1.5 rounded-[var(--v2-radius-pilule)] pl-4 pr-5 text-[15px] ${corpsFort} shadow-[0_6px_20px_rgba(22,22,26,.22)] transition-transform active:scale-[.96] sm:right-4`}
          style={{
            bottom: 'calc(92px + env(safe-area-inset-bottom, 0px))',
            background: 'var(--v2-color-encre)',
            color: 'var(--v2-color-surface)',
            transitionDuration: 'var(--v2-duration-press)',
            transitionTimingFunction: 'var(--v2-ease-out)',
          }}
        >
          <Plus size={20} strokeWidth={2.5} aria-hidden />
          {t('Campagne')}
        </button>
      )}

      {feuille && (
        <FeuilleCampagne
          campagne={feuille.quoi === 'modifier' ? feuille.c : null}
          onClose={() => setFeuille(null)}
          onFait={() => { setFeuille(null); router.refresh() }}
        />
      )}
    </div>
  )
}
