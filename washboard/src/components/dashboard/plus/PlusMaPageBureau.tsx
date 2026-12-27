'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { WasherNavigateur } from '@/lib/washerNavigateur'
import type { Service } from '@/types'
import ApercuPageV2 from '@/components/dashboard/ApercuPageV2'
import { CartePlus, GrilleCartes, LigneCarte, BoutonLien } from '@/components/dashboard/plus/CartePlus'
import { JOURS_AFFICHES, NOMS_COURTS, libelleJour, plagesDuJour, resumeHoraires, type Plage } from '@/lib/horaires'
import { formatDureeFr } from '@/lib/pricing'
import { formatEuros, SITE_URL_FALLBACK } from '@/lib/plan'
import { TRAFFIC_SOURCES, buildTrackedBookingLink } from '@/lib/trafficSources'
import { useT } from '@/components/i18n/I18nProvider'
import { corps, corpsFort } from '@/components/dashboard/typographieV2'

// Onglet « Ma page » de Plus sur ordinateur (étape 2 de la piste H, 2026-12-27) : une page de
// cartes — Mon lien, Prestations et prix, Horaires, Zone, Liens par réseau. Les cartes montrent
// l'essentiel avec les vraies données ; « Modifier » ouvre l'écran détaillé qui existait déjà.
// Une donnée qui n'a pas pu être lue (`undefined`) laisse la carte sans chiffre, jamais un faux zéro.

export type PrestationResume = Pick<Service, 'id' | 'name' | 'price' | 'duration_minutes' | 'en_veille'>

type Props = {
  washer: WasherNavigateur
  prestations?: PrestationResume[]
  plages?: Plage[]
}

const MAX_PRESTATIONS = 5

function useCopie() {
  const [etat, setEtat] = useState<string | null>(null)
  const minuterie = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (minuterie.current) clearTimeout(minuterie.current) }, [])
  async function copier(cle: string, texte: string) {
    let ok = true
    try { await navigator.clipboard.writeText(texte) } catch { ok = false }
    setEtat(ok ? cle : `echec:${cle}`)
    if (minuterie.current) clearTimeout(minuterie.current)
    minuterie.current = setTimeout(() => setEtat(null), 2500)
  }
  return { etat, copier }
}

export default function PlusMaPageBureau({ washer, prestations, plages }: Props) {
  const t = useT()
  const { etat, copier } = useCopie()
  const lien = `${SITE_URL_FALLBACK}/book/${washer.slug}`
  const lienCourt = lien.replace(/^https?:\/\//, '')
  const libelleCopie = (cle: string, repos: string) => etat === cle ? t('Copié') : etat === `echec:${cle}` ? t('Copie impossible') : repos

  const actives = prestations?.filter(p => !p.en_veille) ?? []
  const enVeille = (prestations?.length ?? 0) - actives.length
  const zone = washer.zone_config

  return (
    <GrilleCartes>
      <CartePlus id="lien" titre={t('Mon lien')} sousTitre={t('Envoyez-le à vos clients ou mettez-le dans votre bio Instagram.')}>
        <div className="flex items-center gap-2 rounded-[12px] border border-[color:var(--v2-filet-fort)] py-1.5 pl-3.5 pr-1.5">
          <span className={`min-w-0 flex-1 truncate text-[14px] ${corpsFort}`}>{lienCourt}</span>
          <button type="button" onClick={() => copier('lien', lien)} className={`h-9 shrink-0 rounded-[9px] px-3 text-[13px] ${corpsFort} text-white`} style={{ background: 'var(--v2-color-accent)' }}>
            {libelleCopie('lien', t('Copier'))}
          </button>
        </div>
        <div className="mt-4 grid grid-cols-[200px_minmax(0,1fr)] items-start gap-4">
          <div className="pointer-events-none overflow-hidden rounded-[12px]" aria-hidden>
            <ApercuPageV2
              nom={washer.name}
              logoUrl={washer.logo_url ?? null}
              message={washer.welcome_message ?? null}
              couleur={washer.brand_color ?? null}
              fond={washer.background_theme ?? null}
            />
          </div>
          <div className="space-y-3">
            <p className={`text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
              {t('C’est ce que voient vos clients quand ils réservent.')}
            </p>
            <div className="flex flex-wrap gap-2">
              <BoutonLien href={`/book/${washer.slug}`} externe>{t('Voir ma page')}</BoutonLien>
              <BoutonLien href="/dashboard/parametres/apparence">{t('Changer l’apparence')}</BoutonLien>
            </div>
            <Link href="/dashboard/parametres/liens" className={`inline-block text-[13px] ${corpsFort} text-[color:var(--v2-color-accent)]`}>{t('Changer mon lien')}</Link>
          </div>
        </div>
      </CartePlus>

      <CartePlus
        id="prestations"
        titre={t('Prestations et prix')}
        sousTitre={t('Ce que vos clients peuvent réserver.')}
        action={{ href: '/dashboard/parametres/prestations', label: t('Modifier') }}
      >
        {prestations === undefined ? (
          <p className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Impossible de lire vos prestations pour le moment.')}</p>
        ) : actives.length === 0 ? (
          <div className="space-y-3">
            <p className={`text-[13.5px] ${corps}`}>{t('Aucune prestation pour l’instant : vos clients ne peuvent pas encore réserver.')}</p>
            <BoutonLien href="/dashboard/parametres/prestations" principal>{t('Ajouter une prestation')}</BoutonLien>
          </div>
        ) : (
          <div>
            {actives.slice(0, MAX_PRESTATIONS).map(p => (
              <LigneCarte
                key={p.id}
                label={p.name}
                valeur={formatDureeFr(p.duration_minutes)}
                droite={<span className={`shrink-0 text-[14px] ${corpsFort}`}>{formatEuros(p.price)} €</span>}
              />
            ))}
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
              <Link href="/dashboard/parametres/prestations" className={`text-[13.5px] ${corpsFort} text-[color:var(--v2-color-accent)]`}>
                {actives.length > MAX_PRESTATIONS ? t('Voir les {n} prestations', { n: actives.length }) : t('+ Ajouter une prestation')}
              </Link>
              {enVeille > 0 && <span className={`text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{enVeille > 1 ? t('{n} en veille', { n: enVeille }) : t('1 en veille')}</span>}
            </div>
          </div>
        )}
      </CartePlus>

      <CartePlus
        id="horaires"
        titre={t('Horaires')}
        sousTitre={t('Les jours et heures où l’on peut vous réserver.')}
        action={{ href: '/dashboard/parametres/horaires', label: t('Modifier') }}
      >
        {plages === undefined ? (
          <p className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Impossible de lire vos horaires pour le moment.')}</p>
        ) : (
          <>
            <div className="grid grid-cols-7 gap-1.5">
              {JOURS_AFFICHES.map(jour => {
                const ouvert = plagesDuJour(plages, jour).length > 0
                return (
                  <span
                    key={jour}
                    title={libelleJour(plages, jour, t)}
                    className={`flex h-10 items-center justify-center rounded-[10px] text-[13px] ${ouvert ? `${corpsFort} text-white` : `${corps} text-[color:var(--v2-color-gris)] border border-[color:var(--v2-filet-fort)]`}`}
                    style={ouvert ? { background: 'var(--v2-color-accent)' } : undefined}
                  >
                    {t(NOMS_COURTS[jour])}
                  </span>
                )
              })}
            </div>
            <p className={`mt-3 text-[13.5px] ${corps}`}>{resumeHoraires(plages, t)}</p>
            <Link href="/dashboard/parametres/horaires" className={`mt-2 inline-block text-[13.5px] ${corpsFort} text-[color:var(--v2-color-accent)]`}>{t('+ Ajouter des congés')}</Link>
          </>
        )}
      </CartePlus>

      <CartePlus
        id="zone"
        titre={t('Zone')}
        sousTitre={t('Jusqu’où vous vous déplacez.')}
        action={{ href: '/dashboard/parametres/prestations#zone', label: t('Modifier') }}
      >
        {!zone || !zone.enabled ? (
          <div className="space-y-1">
            <p className={`text-[13.5px] ${corps}`}>{t('Pas de limite : tout le monde peut réserver.')}</p>
            {washer.base_address && <p className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Départ : {adresse}', { adresse: washer.base_address })}</p>}
          </div>
        ) : zone.type === 'departments' ? (
          <LigneCarte label={t('Départements')} valeur={zone.departments.join(', ') || '—'} />
        ) : (
          <div>
            <LigneCarte label={t('Point de départ')} valeur={zone.center_address || washer.base_address || '—'} />
            <LigneCarte
              label={t('Rayon')}
              valeur={zone.type === 'road' ? t('Par la route') : t('À vol d’oiseau')}
              droite={<span className={`shrink-0 text-[14px] ${corpsFort}`}>{zone.radius_km} km</span>}
            />
          </div>
        )}
      </CartePlus>

      <CartePlus
        id="reseaux"
        titre={t('Liens par réseau')}
        sousTitre={t('Un lien par réseau : vous saurez d’où viennent vos clients.')}
        action={{ href: '/dashboard/parametres/liens', label: t('Tout voir') }}
      >
        <div>
          {TRAFFIC_SOURCES.map(s => {
            const url = buildTrackedBookingLink(lien, s.key)
            return (
              <LigneCarte
                key={s.key}
                label={t(s.label)}
                valeur={`${lienCourt}?utm_source=${s.key}`}
                droite={
                  <button type="button" onClick={() => copier(s.key, url)} className={`h-9 shrink-0 rounded-[9px] border border-[color:var(--v2-filet-fort)] px-3 text-[13px] ${corpsFort} hover:bg-[color:var(--v2-filet)]`}>
                    {libelleCopie(s.key, t('Copier'))}
                  </button>
                }
              />
            )
          })}
        </div>
      </CartePlus>

    </GrilleCartes>
  )
}
