'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Check } from 'lucide-react'
import {
  NOUVEAUTES_OFFRES, PLAN_CARDS, PLAN_PRICES, PLAN_LABELS, PLAN_COULEURS, PLAN_HISTORIQUE, monthsOwed,
  freeMonthsLabel, formatEuros, lienRendezVousBusiness, rendezVousExterne, LIBELLE_CONTACT,
  LIBELLE_RDV_BUSINESS, yearlyPrice, yearlyMonthlyEquivalent, type Plan, type BillingCycle,
} from '@/lib/plan'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import ListeReglagesV2, { type ReglagesListeProps } from '@/components/dashboard/ListeReglagesV2'
import RetourV2 from '@/components/dashboard/RetourV2'
import { useLocale, useT } from '@/components/i18n/I18nProvider'
import { formatDateFR } from '@/lib/subscription'
import { BlocParrainageOffre } from '@/components/dashboard/ParrainageV2'
import { LIEN_BOUTON_BUREAU, police, corps, corpsFort, nom, titre } from '@/components/dashboard/typographieV2'

export type PropsAbonnement = {
  subscriptionStatus: string
  trialEndsAt: string | null
  subscriptionEndsAt: string | null
  plan: Plan
  grandfathered: boolean
  /** `null` : l'offre n'a pas de plafond, ou le comptage n'a pas pu être lu. */
  plafondReservations: number | null
  reservationsCeMois: number | null
  plafondPrestations: number | null
  prestationsAuCatalogue: number | null
  /** Date à laquelle le compteur repart, déjà écrite (« 22 octobre »). */
  remiseAZero: string
  /** Essai terminé sans formule choisie : le compte tourne sur Découverte. */
  doitChoisir: boolean
  /** Liste « Plus », affichée à gauche sur grand écran (voir `ListeReglagesV2.tsx`). */
  liste: ReglagesListeProps
  /** Fin du mois de Pro gagné par parrainage, quand il élève l’offre affichée. */
  proOffertJusquAu?: string | null
}

// « Mon offre », présentation v2. Rien n'est dupliqué côté `lib/plan.ts`.
//
// La grille tarifaire arrivait dans la PWA telle quelle : cartes blanches,
// bleu #1651E8, ombres portées — l'écran vers lequel mènent TOUS les boutons
// « Changer d'offre » de la refonte était le seul à ne pas lui ressembler
// (relevé par Alexandre le 2026-09-29). D'où cette version.
//
// Ordre voulu, propre au téléphone : ce que je paie aujourd'hui, ce qu'il me
// reste, puis ce que je pourrais prendre. La v1 (ordinateur) peut se permettre
// une grille à deux colonnes ; ici les offres s'empilent, une par écran de
// pouce, la sienne en premier repère visuel.

const hero = `${police} [font-weight:var(--v2-type-hero-poids)] [font-stretch:var(--v2-type-hero-largeur)] tracking-[var(--v2-type-hero-tracking)] tabular-nums`

const SURTITRE = 'text-[11px] font-black uppercase tracking-[0.18em]'
const CARTE = 'rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)]'

/** Un encadré de constat — même rôle que les bandeaux colorés de la v1, en
 *  jetons v2 : un filet de la couleur du ton, jamais un aplat criard. */
function Constat({ ton, children }: { ton: 'accent' | 'vert' | 'ambre' | 'rouge'; children: React.ReactNode }) {
  const couleur = `var(--v2-color-${ton})`
  return (
    <p
      className={`rounded-[var(--v2-radius-carte)] border px-3.5 py-3 text-[13.5px] leading-snug ${corpsFort}`}
      style={{ borderColor: `color-mix(in srgb, ${couleur} 30%, transparent)`, color: couleur }}
    >
      {children}
    </p>
  )
}

/** Une jauge « 3 / 5 » en v2 — même règle de couleur que la jauge d'accueil
 *  (`AccueilV2`) : accent tant qu'il reste de la marge, ambre à la dernière,
 *  rouge une fois dépassée. */
function JaugeV2({ titre: intitule, utilise, plafond, unite }: {
  titre: string
  utilise: number
  plafond: number
  unite: string
}) {
  const t = useT()
  const part = Math.min(100, Math.round((utilise / plafond) * 100))
  const chaud = utilise >= plafond
  const proche = !chaud && utilise >= plafond - 1
  const couleur = chaud ? 'var(--v2-color-rouge)' : proche ? 'var(--v2-color-ambre)' : 'var(--v2-color-accent)'

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className={`text-[14px] ${corps}`}>{intitule}</p>
        <p className={`text-[14px] ${corpsFort} tabular-nums`}>
          <span style={{ color: chaud ? couleur : undefined }}>{utilise}</span>
          <span className="text-[color:var(--v2-color-gris)]"> / {plafond}</span>
        </p>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[color:var(--v2-filet)]" aria-hidden>
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${part}%`, backgroundColor: couleur }} />
      </div>
      {chaud && (
        <p className={`mt-1.5 text-[12.5px] leading-snug ${corps}`} style={{ color: couleur }}>{t('Plafond atteint : {unite}', { unite })}</p>
      )}
    </div>
  )
}

export default function AbonnementV2({
  subscriptionStatus, trialEndsAt, subscriptionEndsAt, plan, grandfathered,
  plafondReservations, reservationsCeMois, plafondPrestations, prestationsAuCatalogue,
  remiseAZero, doitChoisir, liste, proOffertJusquAu = null,
}: PropsAbonnement) {
  const t = useT()
  const loc = useLocale()
  const grandEcran = useGrandEcran()
  const [maintenant] = useState(() => Date.now())
  // L'annuel est présélectionné : c'est l'offre qu'on met en avant.
  const [facturation, setFacturation] = useState<BillingCycle>('yearly')
  const rdvBusiness = lienRendezVousBusiness()
  const rdvExterne = rendezVousExterne(rdvBusiness)

  const joursRestants = trialEndsAt
    ? Math.max(0, Math.ceil((new Date(trialEndsAt).getTime() - maintenant) / 86_400_000))
    : null

  // Le tarif suit l'offre EFFECTIVE, jamais la clé brute en base : un compte
  // historique paie son tarif d'origine, pas celui de son plan affiché.
  const prixActuel = grandfathered
    ? PLAN_PRICES[PLAN_HISTORIQUE]
    : PLAN_PRICES[plan] ?? PLAN_PRICES.decouverte

  const dus = subscriptionStatus === 'active' ? 0 : monthsOwed(subscriptionEndsAt, trialEndsAt, new Date(maintenant))
  const moisDus = Math.max(1, dus)
  const montantPour = (prixMensuel: number) =>
    facturation === 'yearly' ? yearlyPrice(prixMensuel) : prixMensuel * moisDus

  const offreAffichee: Plan = grandfathered ? PLAN_HISTORIQUE : plan
  const etat = grandfathered
    ? { texte: t('Accès complet'), ton: 'vert' as const }
    : plan === 'decouverte'
      ? { texte: t('Gratuite, sans paiement'), ton: 'gris' as const }
      : subscriptionStatus === 'active'
        ? { texte: 'Abonnement actif', ton: 'vert' as const }
        : subscriptionStatus === 'trial'
          ? { texte: 'Essai gratuit', ton: 'accent' as const }
          : { texte: t('Abonnement expiré'), ton: 'rouge' as const }

  const contenu = (
    <div
      className={grandEcran
        ? `space-y-5 text-[color:var(--v2-color-encre)] ${police}`
        : `max-w-3xl mx-auto space-y-5 -mx-3 sm:-mx-4 -mt-6 px-3 sm:px-4 pt-6 pb-6 bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] ${police}`}
    >
      <div className={grandEcran ? 'flex items-center' : undefined}>
        {grandEcran && <RetourV2 hrefBureau="/dashboard/parametres/compte#abonnement" label={t('Mon compte')} ariaLabel={t('Retour à Plus')} />}
        <div>
        <h1 className={grandEcran ? `text-[20px] ${titre}` : `text-[21px] ${titre}`}>{t('Mon offre')}</h1>
        <p className={`mt-1 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>
          {t('Ce que vous payez, ce qu’il vous reste, ce que vous pourriez prendre')}
        </p>
        </div>
      </div>

      <div className={grandEcran ? 'grid grid-cols-[repeat(auto-fit,minmax(250px,1fr))] items-stretch gap-4' : 'space-y-5'}>
      {/* ── Ce que je paie aujourd'hui : le héros de l'écran ───────────────── */}
      <section className={`${CARTE} px-4 py-4`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className={`inline-flex items-center gap-1.5 ${SURTITRE} text-[color:var(--v2-color-gris)]`}>
              <span
                className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: PLAN_COULEURS[offreAffichee] }}
                aria-hidden
              />
              {grandfathered ? t('Client historique') : t('Votre offre')}
            </span>
            <p className={`mt-1 text-[24px] leading-none ${titre}`}>{PLAN_LABELS[offreAffichee]}</p>
            <p
              className={`mt-2 text-[13px] ${corpsFort}`}
              style={{ color: etat.ton === 'gris' ? 'var(--v2-color-gris)' : `var(--v2-color-${etat.ton})` }}
            >
              {etat.texte}
            </p>
          </div>
          <p className={`shrink-0 text-right text-[26px] leading-none ${hero}`}>
            {!grandfathered && PLAN_CARDS.find(c => c.key === plan)?.surDevis ? t(LIBELLE_CONTACT) : prixActuel === 0 ? t('Gratuit') : <>{prixActuel} €<span className={`block text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('par mois')}</span></>}
          </p>
        </div>

        <div className="mt-4 space-y-2.5">
          {proOffertJusquAu && (
            <Constat ton="vert">{t('Pro offert jusqu’au {date}, puis retour à {offre}', { date: formatDateFR(proOffertJusquAu, loc), offre: PLAN_LABELS[plan] })}</Constat>
          )}
          {doitChoisir && (
            <Constat ton="accent">{t('Votre essai est terminé, et rien n’est perdu : page de réservation, agenda et clients sont toujours là. En attendant votre choix, le compte tourne sur Découverte, limitée à {v0} réservations par mois.', { v0: plafondReservations ?? 5 })}</Constat>
          )}
          {subscriptionStatus === 'trial' && joursRestants !== null && (
            <Constat ton={joursRestants <= 7 ? 'ambre' : 'accent'}>
              {joursRestants === 0
                ? t('Votre essai gratuit a expiré aujourd’hui.')
                : t('Il vous reste {joursRestants} jour{v1} d’essai gratuit.', { joursRestants, v1: joursRestants > 1 ? 's' : '' })}
            </Constat>
          )}
          {subscriptionStatus === 'active' && (plan !== 'decouverte' || grandfathered) && (
            <Constat ton="vert">{t('Votre abonnement est actif. Merci de votre confiance !')}</Constat>
          )}
          {subscriptionStatus === 'expired' && (
            <Constat ton="rouge">
              {t('Votre accès est suspendu. Réglez votre abonnement pour retrouver l’accès complet.')}
            </Constat>
          )}
          {dus > 1 && (
            <Constat ton="ambre">{t('{dus} mois de paiement en retard. Régularisez pour éviter la suspension de votre page de réservation.', { dus })}</Constat>
          )}
        </div>
      </section>

      <div className={grandEcran ? 'contents' : 'space-y-5'}>
      <BlocParrainageOffre />

      {/* ── Ce qu'il me reste ──────────────────────────────────────────────── */}
      {(plafondReservations !== null || plafondPrestations !== null) && (
        <section className={`${CARTE} px-4 py-4`}>
          <h2 className={`text-[14px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>{t('Votre consommation')}</h2>
          <div className="mt-3 space-y-4">
            {plafondReservations !== null && reservationsCeMois !== null && (
              <JaugeV2
                titre={t('Réservations ce mois')}
                utilise={reservationsCeMois}
                plafond={plafondReservations}
                unite={t('vos clients ne peuvent plus réserver en ligne jusqu’au {remiseAZero}.', { remiseAZero })}
              />
            )}
            {plafondPrestations !== null && prestationsAuCatalogue !== null && (
              <JaugeV2
                titre={t('Prestations au catalogue')}
                utilise={prestationsAuCatalogue}
                plafond={plafondPrestations}
                unite="vous ne pouvez plus en ajouter."
              />
            )}
          </div>
          <p className={`mt-3 text-[12.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{t('Les réservations se remettent à zéro le {remiseAZero}, puis tous les mois à cette date. Les rendez-vous annulés ne comptent pas.', { remiseAZero })}</p>
        </section>
      )}

      </div>
      </div>

      {/* ── Ce que je pourrais prendre ─────────────────────────────────────── */}
      <section>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className={`text-[14px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>{t('Nos offres')}</h2>
          {/* Bascule mensuel / annuel : mêmes pilules que les onglets des autres
              écrans v2, plutôt que l'interrupteur du site. */}
          <div className="flex gap-1.5" role="tablist" aria-label={t('Rythme de facturation')}>
            {([['monthly', 'Mensuel'], ['yearly', 'Annuel']] as const).map(([cle, libelle]) => (
              <button
                key={cle}
                type="button"
                role="tab"
                aria-selected={facturation === cle}
                onClick={() => setFacturation(cle)}
                className={`h-9 min-[880px]:h-10 shrink-0 rounded-[var(--v2-radius-pilule)] px-3.5 text-[12.5px] min-[880px]:px-4 min-[880px]:text-[13.5px] ${corpsFort} transition-colors ${
                  facturation === cle
                    ? 'border border-[color:var(--v2-color-encre)] bg-[color:var(--v2-color-encre)] text-[color:var(--v2-color-surface)]'
                    : 'border border-[color:var(--v2-filet-fort)] bg-transparent text-[color:var(--v2-color-gris)]'
                }`}
              >
                {t(libelle)}
              </button>
            ))}
          </div>
        </div>

        {grandfathered && (
          <p className={`mt-2 text-[13px] leading-snug ${corps}`} style={{ color: 'var(--v2-color-vert)' }}>{t('Client historique : toutes les fonctionnalités sont incluses, sans changer d’offre —{v0}{v1}.', { v0: ' ', v1: facturation === 'yearly'
              ? `${formatEuros(yearlyMonthlyEquivalent(PLAN_PRICES[PLAN_HISTORIQUE]))} €/mois, soit ${formatEuros(yearlyPrice(PLAN_PRICES[PLAN_HISTORIQUE]))} €/an`
              : `${formatEuros(PLAN_PRICES[PLAN_HISTORIQUE])} €/mois` })}</p>
        )}

        <div className={grandEcran ? 'mt-3 grid grid-cols-[repeat(auto-fit,minmax(250px,1fr))] gap-3' : 'mt-3 space-y-3'}>
          {PLAN_CARDS.map(carte => {
            const actuelle = !grandfathered && plan === carte.key
            return (
              <article
                key={carte.key}
                className={`${CARTE} flex flex-col px-4 py-4`}
                style={actuelle ? { borderColor: 'var(--v2-color-accent)' } : undefined}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <p className={`flex items-center gap-2 text-[16px] ${nom}`}>
                    <span
                      className="inline-block h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: PLAN_COULEURS[carte.key] }}
                      aria-hidden
                    />
                    {carte.name}
                  </p>
                  {actuelle && (
                    <span
                      className={`shrink-0 rounded-[var(--v2-radius-pilule)] px-2 py-0.5 text-[11px] ${corpsFort} text-white`}
                      style={{ background: 'var(--v2-color-accent)' }}
                    >
                      {t('Actuelle')}
                    </span>
                  )}
                </div>

                <p className={`mt-1.5 text-[22px] leading-none ${hero}`}>
                  {carte.surDevis ? (
                    <span className={`text-[16px] ${titre}`}>{LIBELLE_CONTACT}</span>
                  ) : carte.price === 0 ? (
                    t('Gratuit')
                  ) : (
                    <>
                      {carte.from && <span className={`text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('dès')} </span>}
                      {facturation === 'yearly' ? formatEuros(yearlyMonthlyEquivalent(carte.price)) : carte.price} €
                      <span className={`text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('/mois')}</span>
                    </>
                  )}
                </p>

                {facturation === 'yearly' && carte.price > 0 && !carte.surDevis && (
                  <p className={`mt-1 text-[12px] ${corpsFort}`} style={{ color: 'var(--v2-color-vert)' }}>{t('Soit {formatEuros} €/an — {freeMonthsLabel}', { formatEuros: formatEuros(yearlyPrice(carte.price)), freeMonthsLabel: freeMonthsLabel() })}</p>
                )}

                <p className={`mt-1.5 text-[12.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
                  {t(carte.tagline)}
                </p>

                <ul className="mt-3 flex-1 space-y-1.5">
                  {carte.features.map(f => (
                    <li key={f} className={`flex items-start gap-2 text-[13px] leading-snug ${corps}`}>
                      <Check size={14} strokeWidth={2.5} className="mt-0.5 shrink-0" style={{ color: 'var(--v2-color-vert)' }} aria-hidden />
                      <span>
                        {t(f)}
                        {NOUVEAUTES_OFFRES.includes(f) && <span className={`ml-1.5 inline-block rounded-full px-2 py-0.5 text-[11px] leading-none ${corpsFort}`} style={{ color: 'var(--v2-color-accent)', background: 'color-mix(in srgb, var(--v2-color-accent) 12%, transparent)' }}>{t('Nouveau')}</span>}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-4">
                  {grandfathered ? (
                    <p className={`rounded-[var(--v2-radius-bouton)] py-2.5 text-center text-[13px] ${corpsFort}`} style={{ color: 'var(--v2-color-vert)', background: 'color-mix(in srgb, var(--v2-color-vert) 10%, transparent)' }}>
                      {t('Inclus dans votre plan')}
                    </p>
                  ) : actuelle ? (
                    <p className={`rounded-[var(--v2-radius-bouton)] bg-[color:var(--v2-filet)] py-2.5 text-center text-[13px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>
                      {t('Votre offre actuelle')}
                    </p>
                  ) : carte.surDevis ? (
                    <a
                      href={rdvBusiness}
                      {...(rdvExterne ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                      className={`flex h-11 items-center justify-center rounded-[var(--v2-radius-bouton)] text-[14px] text-white ${corpsFort} transition-transform active:scale-[.98]`}
                      style={{ background: 'var(--v2-color-accent)' }}
                    >
                      {t(LIBELLE_RDV_BUSINESS)}
                    </a>
                  ) : carte.price === 0 ? (
                    <p className={`rounded-[var(--v2-radius-bouton)] bg-[color:var(--v2-filet)] py-2.5 text-center text-[13px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>
                      {t('Sans paiement')}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {facturation === 'monthly' && moisDus > 1 && (
                        <p className={`text-center text-[12px] ${corpsFort}`} style={{ color: 'var(--v2-color-ambre)' }}>{t('{moisDus} mois dus — total {v1} €', { moisDus, v1: carte.price * moisDus })}</p>
                      )}
                      {facturation === 'yearly' && (
                        <p className={`text-center text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>
                          {t('12 mois payés en une fois')}
                        </p>
                      )}
                      <a
                        href={`https://paypal.me/WashBoardSAAS/${montantPour(carte.price)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`flex h-11 items-center justify-center rounded-[var(--v2-radius-bouton)] text-[14px] text-white ${corpsFort} transition-transform active:scale-[.98]`}
                        style={{ background: '#003087' }}
                      >{t('PayPal — {formatEuros} €', { formatEuros: formatEuros(montantPour(carte.price)) })}</a>
                    </div>
                  )}
                </div>
              </article>
            )
          })}
        </div>

        {!grandfathered && (
          <p className={`mt-4 text-center text-[12.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
            {t('Après réception de votre paiement, votre abonnement est activé à la main sous 24 h ouvrées.')}
          </p>
        )}
      </section>

      {/* ── Questions fréquentes ───────────────────────────────────────────── */}
      <section className={`${CARTE} overflow-hidden`}>
        <h2 className={`px-4 pt-4 text-[14px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>{t('Questions fréquentes')}</h2>
        <div className={grandEcran ? 'mt-1 grid grid-cols-2 pb-2' : 'mt-1 divide-y divide-[color:var(--v2-filet)]'}>
          {[
            { q: t('Comment annuler mon abonnement ?'), r: t('Écrivez-nous à novaflows.pro@gmail.com. La résiliation prend effet à la fin de la période payée : vous gardez l’accès jusque-là.') },
            { q: t('Mes données sont-elles conservées si j’arrête ?'), r: t('Oui : clients, rendez-vous et historique sont gardés 30 jours après la résiliation.') },
            { q: t('Puis-je changer de mode de paiement ?'), r: t('Oui, écrivez-nous à tout moment.') },
            { q: t('Comment changer d’offre ?'), r: t('Payez l’offre voulue ci-dessus, ou écrivez-nous : nous l’activons sous 24 h.') },
          ].map(({ q, r }) => (
            <div key={q} className="px-4 py-3">
              <p className={`text-[13.5px] ${corpsFort}`}>{q}</p>
              <p className={`mt-0.5 text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{r}</p>
            </div>
          ))}
        </div>
      </section>

      <p className={`text-center text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
        {t('Une question sur les offres ?')}{' '}
        <Link href="/dashboard/assistance" className={`${corpsFort} min-[880px]:ml-2 ${LIEN_BOUTON_BUREAU}`} style={{ color: 'var(--v2-color-accent)' }}>
          {t('Écrire à l’équipe')}
        </Link>
      </p>
    </div>
  )

  if (!grandEcran) return contenu

  return (
    <div className="flex flex-col gap-5">
      <div className="w-full">
        <ListeReglagesV2 {...liste} selection="abonnement" />
      </div>
      <div className="min-w-0 flex-1">{contenu}</div>
    </div>
  )
}
