'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { WasherNavigateur } from '@/lib/washerNavigateur'
import type { Service } from '@/types'
import { CartePlus, GrilleCartes } from '@/components/dashboard/plus/CartePlus'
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
  // « Tout voir » déplie les liens par réseau dans la carte ; replié, seul le lien de base.
  const [tousLesLiens, setTousLesLiens] = useState(false)

  return (
    <GrilleCartes>
      <CartePlus demi id="lien" titre={t('Mon lien')} sousTitre={t('Envoyez-le à vos clients ou mettez-le dans votre bio Instagram.')}>
        <span className={`flex h-11 min-w-0 items-center truncate rounded-[11px] border border-[color:var(--v2-filet-fort)] px-3.5 text-[14px] ${corpsFort}`}>{lienCourt}</span>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => copier('lien', lien)} className={`h-10 rounded-[11px] px-4 text-[13.5px] ${corpsFort} text-white`} style={{ background: 'var(--v2-color-accent)' }}>
            {libelleCopie('lien', t('Copier le lien'))}
          </button>
          <a href={`/book/${washer.slug}`} className={`inline-flex h-10 items-center rounded-[11px] border border-[color:var(--v2-filet-fort)] px-4 text-[13.5px] ${corpsFort} hover:bg-[color:var(--v2-filet)]`}>
            {t('Voir ma page')}
          </a>
          <button type="button" aria-expanded={tousLesLiens} aria-controls="liens-par-reseau" onClick={() => setTousLesLiens(v => !v)} className={`ml-auto h-10 px-1 text-[13.5px] ${corpsFort} text-[color:var(--v2-color-accent)]`}>
            {tousLesLiens ? t('Masquer') : t('Tout voir')}
          </button>
        </div>
        {tousLesLiens && (
          <div id="liens-par-reseau" className="mt-3 space-y-2">
            <p className={`text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Un lien par réseau : vous saurez d’où viennent vos clients.')}</p>
            {TRAFFIC_SOURCES.map(src => (
              <div key={src.key} className="flex items-center gap-2 rounded-[11px] border border-[color:var(--v2-filet-fort)] py-1.5 pl-3 pr-1.5">
                <span className="min-w-0 flex-1">
                  <span className={`block text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{t(src.label)}</span>
                  <span className={`block truncate text-[13px] ${corpsFort}`}>{lienCourt}?utm_source={src.key}</span>
                </span>
                <button type="button" onClick={() => copier(src.key, buildTrackedBookingLink(lien, src.key))} className={`h-8 shrink-0 rounded-[8px] px-2.5 text-[12.5px] ${corpsFort} text-[color:var(--v2-color-accent)] hover:bg-[color:var(--v2-filet)]`}>
                  {libelleCopie(src.key, t('Copier'))}
                </button>
              </div>
            ))}
            <Link href="/dashboard/parametres/liens" className={`inline-block pt-1 text-[13px] ${corpsFort} text-[color:var(--v2-color-accent)]`}>{t('Changer mon lien')}</Link>
          </div>
        )}
      </CartePlus>

      <CartePlus demi id="zone" titre={t('Ma zone')} sousTitre={t('Jusqu’où vous vous déplacez.')} action={{ href: '/dashboard/parametres/prestations#zone', label: t('Modifier') }}>
        {!zone || !zone.enabled ? (
          <p className={`text-[13.5px] ${corps}`}>{t('Pas de limite : tout le monde peut réserver.')}</p>
        ) : zone.type === 'departments' ? (
          <Valeur label={t('Départements')} valeur={zone.departments.join(', ') || '—'} />
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-3">
            <Valeur label={t('Ville de départ')} valeur={zone.center_address || washer.base_address || '—'} />
            <Valeur label={t('Rayon')} valeur={`${zone.radius_km} km`} />
          </div>
        )}
      </CartePlus>

      <CartePlus id="prestations" titre={t('Mes prestations et prix')} sousTitre={t('Ce que vos clients peuvent réserver.')}>
        {prestations === undefined ? (
          <p className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Impossible de lire vos prestations pour le moment.')}</p>
        ) : actives.length === 0 ? (
          <p className={`text-[13.5px] ${corps}`}>{t('Aucune prestation pour l’instant : vos clients ne peuvent pas encore réserver.')}</p>
        ) : (
          <ul>
            {actives.slice(0, MAX_PRESTATIONS).map(p => (
              <li key={p.id} className="flex min-h-[44px] items-center gap-4 border-t border-[color:var(--v2-filet)] first:border-t-0">
                <span className={`min-w-0 flex-1 truncate text-[14px] ${corps}`}>{p.name}</span>
                <span className={`w-16 shrink-0 text-right text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{formatDureeFr(p.duration_minutes)}</span>
                <span className={`w-16 shrink-0 text-right text-[14px] ${corpsFort}`}>{formatEuros(p.price)} €</span>
                <Link href="/dashboard/parametres/prestations" className={`shrink-0 text-[13px] ${corpsFort} text-[color:var(--v2-color-accent)]`}>{t('Modifier')}</Link>
              </li>
            ))}
          </ul>
        )}
        {prestations !== undefined && (
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
            <Link href="/dashboard/parametres/prestations" className={`text-[13.5px] ${corpsFort} text-[color:var(--v2-color-accent)]`}>
              {actives.length > MAX_PRESTATIONS ? t('Voir les {n} prestations', { n: actives.length }) : t('+ Ajouter une prestation')}
            </Link>
            {enVeille > 0 && <span className={`text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{enVeille > 1 ? t('{n} en veille', { n: enVeille }) : t('1 en veille')}</span>}
          </div>
        )}
      </CartePlus>

      <CartePlus id="horaires" titre={t('Mes horaires')} sousTitre={t('Les jours et heures où l’on peut vous réserver.')} action={{ href: '/dashboard/parametres/horaires', label: t('Modifier') }}>
        {plages === undefined ? (
          <p className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Impossible de lire vos horaires pour le moment.')}</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-1.5">
              {JOURS_AFFICHES.map(jour => {
                const ouvert = plagesDuJour(plages, jour).length > 0
                return (
                  <span
                    key={jour}
                    title={libelleJour(plages, jour, t)}
                    className={`flex h-9 w-11 items-center justify-center rounded-[9px] text-[12.5px] ${ouvert ? `${corpsFort} text-white` : `${corps} border border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-gris)]`}`}
                    style={ouvert ? { background: 'var(--v2-color-accent)' } : undefined}
                  >
                    {t(NOMS_COURTS[jour])}
                  </span>
                )
              })}
            </div>
            <p className={`mt-3 text-[13.5px] ${corps}`}>{resumeHoraires(plages, t)}</p>
            <Link href="/dashboard/parametres/horaires" className={`mt-2 inline-block text-[13px] ${corpsFort} text-[color:var(--v2-color-accent)]`}>{t('+ Ajouter des congés')}</Link>
          </>
        )}
      </CartePlus>
    </GrilleCartes>
  )
}

/** Une valeur dans un cadre, sous son libellé (lecture seule : « Modifier » ouvre l'écran). */
function Valeur({ label, valeur }: { label: string; valeur: string }) {
  return (
    <div className="min-w-0">
      <span className={`block text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{label}</span>
      <span className={`mt-1 flex h-10 items-center truncate rounded-[10px] bg-[color:var(--v2-filet)] px-3 text-[14px] ${corps}`}>{valeur}</span>
    </div>
  )
}
