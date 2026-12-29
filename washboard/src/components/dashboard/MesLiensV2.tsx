'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import { Check } from 'lucide-react'
import { BOUTON, PRESSION, corps, corpsFort, titre } from '@/components/dashboard/FeuilleV2'
import { CarteListe } from '@/components/dashboard/ListeV2'
import { ConfirmationSuppression, nom } from '@/components/dashboard/PrestationsUiV2'
import ServicesSite from '@/components/dashboard/ServicesSite'
import FeuilleLienV2 from '@/components/dashboard/FeuilleLienV2'
import { enregistrerSlug } from '@/lib/lienReservation'
import { lienCourtOuvert } from '@/lib/lienCourt'
import { SITE_URL_FALLBACK } from '@/lib/plan'
import { TRAFFIC_SOURCES, buildTrackedBookingLink } from '@/lib/trafficSources'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import ListeReglagesV2, { type ReglagesListeProps } from '@/components/dashboard/ListeReglagesV2'
import RetourV2 from '@/components/dashboard/RetourV2'
import { useT } from '@/components/i18n/I18nProvider'
import { lienReservationPublic } from '@/lib/slug'

// « Mes liens » — refonte 2026, destination NEUVE de « Plus » (demande d'Alexandre,
// 2026-09-25 : « change l'intérieur de mes exports et liens pour que ce soit dans le
// design de l'application, et mets juste mes liens »).
//
// Ce que l'écran donne : le lien de réservation du laveur, et un lien par réseau
// (`?utm_source=…`) pour que la source d'un client s'affiche fiablement dans Chiffres
// même quand Instagram ou TikTok ne transmettent pas l'origine du clic. Mêmes liens,
// même source (`lib/trafficSources.ts`) que la carte « Liens par réseau » du site.
//
// Le laveur peut aussi changer la fin de son lien (le « slug »), comme sur l'ancien écran :
// une feuille de saisie, puis une confirmation qui dit que l'ancien lien cessera de
// fonctionner (demande d'Alexandre, 2026-09-25).
//
// L'export Excel des réservations, qui vivait sur l'ancien écran CRM, n'est PAS repris
// ici (demande : « juste mes liens ») : voir TODO.md.

const DUREE_COPIE_MS = 1800

type Copie = { cle: string; ok: boolean } | null

const sansAbonnement = () => () => {}

export default function MesLiensV2({ slug: slugServeur, liste }: { slug: string; liste: ReglagesListeProps }) {
  const t = useT()
  const router = useRouter()
  const grandEcran = useGrandEcran()
  // Le lien suit tout de suite un changement réussi, sans attendre le rechargement.
  const [slug, setSlug] = useState(slugServeur)
  const [feuille, setFeuille] = useState(false)
  const [nouveau, setNouveau] = useState<string | null>(null)
  const [changementEnCours, setChangementEnCours] = useState(false)
  const [changementErreur, setChangementErreur] = useState<string | null>(null)
  const base = lienReservationPublic(slug, SITE_URL_FALLBACK)
  // Lien court (lib/lienCourt.ts), en test : le même lien partout, la source est reconnue toute seule.
  const court = lienCourtOuvert(slug) ? `${SITE_URL_FALLBACK}/${slug}` : null
  const lienPrincipal = court ?? base
  const [copie, setCopie] = useState<Copie>(null)
  const minuterie = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (minuterie.current) clearTimeout(minuterie.current) }, [])

  // Faux au rendu serveur, puis lu dans le navigateur (évite un écart à l'hydratation).
  const peutPartager = useSyncExternalStore(sansAbonnement, () => typeof navigator.share === 'function', () => false)

  async function copier(cle: string, lien: string) {
    let ok = true
    try {
      await navigator.clipboard.writeText(lien)
    } catch {
      ok = false
    }
    setCopie({ cle, ok })
    if (minuterie.current) clearTimeout(minuterie.current)
    minuterie.current = setTimeout(() => setCopie(c => (c?.cle === cle ? null : c)), DUREE_COPIE_MS)
  }

  async function confirmerChangement() {
    if (!nouveau || changementEnCours) return
    setChangementEnCours(true)
    setChangementErreur(null)
    const r = await enregistrerSlug(nouveau)
    setChangementEnCours(false)
    if (!r.ok) { setChangementErreur(r.message); return }
    setSlug(nouveau)
    setNouveau(null)
    setFeuille(false)
    router.refresh()
  }

  async function partager() {
    try {
      await navigator.share({ url: lienPrincipal, title: t('Réserver un lavage') })
    } catch {
      // Feuille de partage fermée sans choisir : rien à dire.
    }
  }

  const affiche = (lien: string) => lien.replace(/^https?:\/\/(www\.)?/, '')
  const messageCopie = copie
    ? (copie.ok ? t('Lien copié.') : t('Copie impossible : maintenez le doigt sur le lien pour le copier.'))
    : ''

  const boutonChanger = (
        <button
          type="button"
          onClick={() => setFeuille(true)}
          className={grandEcran
            ? `${BOUTON} border border-[color:var(--v2-filet-fort)] !text-[14px]`
            : `-mb-2 mt-2 flex min-h-11 items-center text-[14px] ${corpsFort} underline decoration-[color:var(--v2-filet-fort)] underline-offset-4`}
        >
          {t('Changer mon lien')}
        </button>
  )

  const contenu = (
    <div
      className={grandEcran
        ? 'text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]'
        : 'max-w-3xl mx-auto -mx-3 sm:-mx-4 -mt-6 px-3 sm:px-4 pt-3 pb-6 bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]'}
    >
      <div className="flex items-center gap-1 pb-3">
        <RetourV2 href="/dashboard/parametres" hrefBureau="/dashboard/parametres#lien" label={t('Ma page')} ariaLabel={t('Retour à Plus')} />
        <div className="min-w-0 flex-1">
          <h1 className={`text-[24px] leading-none ${titre}`}>{t('Mes liens')}</h1>
          <p className={`mt-1.5 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>
            {t('À partager avec vos clients')}
          </p>
        </div>
      </div>

      <section
        aria-label={t('Lien de réservation')}
        className="mt-1 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-4"
      >
        <p className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Votre lien de réservation')}</p>
        <p className={`mt-1.5 break-all text-[17px] leading-snug ${corpsFort}`}>{affiche(lienPrincipal)}</p>
        {court && <p className={`mt-1.5 text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{t('Mettez ce lien partout : il reconnaît tout seul Instagram, TikTok et Facebook.')}</p>}
        <div className="mt-4 flex gap-2.5">
          <button
            type="button"
            onClick={() => copier('principal', lienPrincipal)}
            className={`${BOUTON} ${grandEcran ? 'w-56' : 'flex-1'} gap-2 text-white`}
            style={{ background: 'var(--v2-color-accent)', ...PRESSION }}
          >
            {copie?.cle === 'principal' && copie.ok && <Check size={18} strokeWidth={2.5} aria-hidden />}
            {copie?.cle === 'principal' && copie.ok ? t('Copié') : t('Copier le lien')}
          </button>
          {peutPartager && (
            <button
              type="button"
              onClick={partager}
              className={`${BOUTON} border border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-encre)]`}
              style={PRESSION}
            >
              {t('Partager')}
            </button>
          )}
          {grandEcran && boutonChanger}
        </div>
        {!grandEcran && boutonChanger}
      </section>

      {!court && <section aria-label={t('Un lien par réseau')} className="mt-[26px]">
        <h2 className={`px-0.5 text-[19px] leading-tight ${titre}`}>{t('Un lien par réseau')}</h2>
        <p className={`mt-1.5 px-0.5 pb-3 text-[13.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
          {t('Partagez le lien du réseau où vous publiez : vous saurez d’où viennent vos clients, même quand Instagram ou TikTok ne le disent pas.')}
        </p>
        <CarteListe>
          <ul className="divide-y divide-[color:var(--v2-filet)]">
            {TRAFFIC_SOURCES.map(source => {
              const lien = buildTrackedBookingLink(base, source.key)
              const [libelle, precision] = source.label.split(' (')
              const fait = copie?.cle === source.key && copie.ok
              return (
                <li key={source.key}>
                  <button
                    type="button"
                    onClick={() => copier(source.key, lien)}
                    aria-label={t('Copier le lien {libelle}', { libelle })}
                    className="flex min-h-[60px] w-full items-center gap-3 py-2.5 text-left"
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className={`text-[15.5px] ${nom}`}>
                        {libelle}
                        {precision && (
                          <span className={`ml-1.5 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>
                            {precision.replace(/\)$/, '').toLowerCase()}
                          </span>
                        )}
                      </span>
                      <span className={`truncate text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('{v0}/…?utm_source={key}', { v0: affiche(base).split('/')[0], key: source.key })}</span>
                    </span>
                    <span
                      className={`flex shrink-0 items-center gap-1 text-[14.5px] ${corpsFort}`}
                      style={{ color: fait ? 'var(--v2-color-vert)' : 'var(--v2-color-accent)' }}
                    >
                      {fait && <Check size={16} strokeWidth={2.5} aria-hidden />}
                      {fait ? t('Copié') : t('Copier')}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </CarteListe>
      </section>}

      <ServicesSite />

      {feuille && (
        <FeuilleLienV2
          slug={slug}
          prefixe={`${affiche(SITE_URL_FALLBACK)}/`}
          onContinuer={s => { setChangementErreur(null); setNouveau(s) }}
          // Sous la confirmation, Échap et la poignée ne ferment que la confirmation.
          onClose={nouveau ? () => {} : () => setFeuille(false)}
        />
      )}
      {nouveau && (
        <ConfirmationSuppression
          titre={t('Changer votre lien ?')}
          texte={t('L’ancien lien ({affiche}) ne fonctionnera plus. Remplacez-le partout où vous l’avez publié : bio Instagram, cartes de visite, QR codes.', { affiche: affiche(base) })}
          libelleAction={t('Changer le lien')}
          libelleEnCours="Changement…"
          enCours={changementEnCours}
          erreur={changementErreur}
          onConfirmer={confirmerChangement}
          onClose={() => setNouveau(null)}
        />
      )}

      <p role="status" className="sr-only">{messageCopie}</p>
      {copie && !copie.ok && (
        <p role="alert" className={`mt-4 flex items-start gap-2 text-[13.5px] leading-snug ${corps}`}>
          <span className="mt-[7px] h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: 'var(--v2-color-rouge)' }} aria-hidden />
          {messageCopie}
        </p>
      )}
    </div>
  )

  if (!grandEcran) return contenu

  return (
    <div className="flex flex-col gap-5">
      <div className="w-full">
        {/* `slug` suit le changement local (voir plus haut) plutôt que `liste.slug`, figé au
            chargement de la page : sans ça, le lien « Voir » de la liste resterait sur
            l'ancien lien juste après un changement réussi. */}
        <ListeReglagesV2 {...liste} slug={slug} selection="liens" />
      </div>
      <div className="min-w-0 flex-1">{contenu}</div>
    </div>
  )
}
