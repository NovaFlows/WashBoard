'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { WasherNavigateur } from '@/lib/washerNavigateur'
import type { Service } from '@/types'
import { BOUTON_CARTE, CartePlus, GrilleCartes } from '@/components/dashboard/plus/CartePlus'
import { JOURS_AFFICHES, NOMS_COURTS, libellePlage, plagesDuJour, type Plage } from '@/lib/horaires'
import { formatDureeFr } from '@/lib/pricing'
import { formatEuros, SITE_URL_FALLBACK } from '@/lib/plan'
import { useT } from '@/components/i18n/I18nProvider'
import { corps, corpsFort } from '@/components/dashboard/typographieV2'
import { lienReservationPublic } from '@/lib/slug'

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
const LISTE_PRESTATIONS = '/dashboard/parametres/prestations?vue=prestations'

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
  const lien = lienReservationPublic(washer.slug, SITE_URL_FALLBACK)
  const lienCourt = lien.replace(/^https?:\/\//, '')
  const libelleCopie = (cle: string, repos: string) => etat === cle ? t('Copié') : etat === `echec:${cle}` ? t('Copie impossible') : repos

  const actives = prestations?.filter(p => !p.en_veille) ?? []
  const enVeille = (prestations?.length ?? 0) - actives.length
  const zone = washer.zone_config
  // Même règle que l'écran Prestations : allumé tant que le laveur ne l'a pas éteint.
  const typeDemande = washer.demander_type_vehicule !== false

  return (
    <GrilleCartes>
      <CartePlus demi id="lien" titre={t('Mon lien')} sousTitre={t('Envoyez-le à vos clients ou mettez-le dans votre bio Instagram.')}>
        <span className={`flex h-11 min-w-0 items-center truncate rounded-[11px] border border-[color:var(--v2-filet-fort)] px-3.5 text-[14px] ${corpsFort}`}>{lienCourt}</span>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => copier('lien', lien)} className={`h-10 rounded-[11px] px-4 text-[13.5px] ${corpsFort} text-white`} style={{ background: 'var(--v2-color-accent)' }}>
            {libelleCopie('lien', t('Copier le lien'))}
          </button>
          <Link href="/dashboard/parametres/liens" className={BOUTON_CARTE}>{t('Changer mon lien')}</Link>
          <a href={`/book/${washer.slug}`} className={`inline-flex h-10 items-center rounded-[11px] border border-[color:var(--v2-filet-fort)] px-4 text-[13.5px] ${corpsFort} hover:bg-[color:var(--v2-filet)]`}>
            {t('Voir ma page')}
          </a>
        </div>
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
              <li key={p.id} className="flex min-h-[56px] items-center gap-4 border-t border-[color:var(--v2-filet)] first:border-t-0">
                <span className={`min-w-0 flex-1 truncate text-[14px] ${corps}`}>{p.name}</span>
                <span className={`w-16 shrink-0 text-right text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{formatDureeFr(p.duration_minutes)}</span>
                <span className={`w-16 shrink-0 text-right text-[14px] ${corpsFort}`}>{formatEuros(p.price)} €</span>
                <Link href={`${LISTE_PRESTATIONS}&modifier=${p.id}`} aria-label={t('Modifier {name}', { name: p.name })} className={`shrink-0 ${BOUTON_CARTE}`}>{t('Modifier')}</Link>
              </li>
            ))}
          </ul>
        )}
        {prestations !== undefined && (
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
            {actives.length > MAX_PRESTATIONS && (
              <Link href={LISTE_PRESTATIONS} className={BOUTON_CARTE}>{t('Voir les {n} prestations', { n: actives.length })}</Link>
            )}
            {enVeille > 0 && <span className={`text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{enVeille > 1 ? t('{n} en veille', { n: enVeille }) : t('1 en veille')}</span>}
            <Link href={`${LISTE_PRESTATIONS}&ajouter=1`} className={`ml-auto ${BOUTON_CARTE}`}>{t('+ Ajouter une prestation')}</Link>
          </div>
        )}
      </CartePlus>

      {/* Alexandre (2026-12-29) : depuis la carte des prestations, « Modifier » ouvre la fiche puis ramène ici,
          et les interrupteurs de l'écran Prestations (type de véhicule, marque, silhouette…) n'étaient plus à portée. */}
      <CartePlus id="reglages-reservation" titre={t('Réglages de réservation')} sousTitre={t('Ce que vos clients choisissent en réservant.')} action={{ href: `${LISTE_PRESTATIONS}#reglages`, label: t('Modifier') }}>
        <div className="grid grid-cols-3 gap-3">
          <Valeur label={t('Type de véhicule')} valeur={typeDemande ? t('Oui') : t('Non')} />
          {typeDemande && <Valeur label={t('Recherche par marque et modèle')} valeur={washer.recherche_voiture === true ? t('Oui') : t('Non')} />}
          {typeDemande && <Valeur label={t('Silhouette du véhicule')} valeur={washer.silhouettes_vehicules === false ? t('Non') : washer.silhouettes_couleur === true ? t('En couleur') : t('En gris')} />}
          <Valeur label={t('Plusieurs prestations par réservation')} valeur={washer.plusieurs_prestations === true ? t('Oui') : t('Non')} />
          <Valeur
            label={t('Sur place')}
            valeur={washer.besoin_prise === true && washer.besoin_eau === true ? t('Prise électrique et point d’eau')
              : washer.besoin_prise === true ? t('Prise électrique')
              : washer.besoin_eau === true ? t('Point d’eau')
              : t('Rien à prévoir')}
          />
        </div>
      </CartePlus>

      <CartePlus id="horaires" titre={t('Mes horaires')} sousTitre={t('Les jours et heures où l’on peut vous réserver.')} action={{ href: '/dashboard/parametres/horaires', label: t('Modifier') }}>
        {plages === undefined ? (
          <p className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Impossible de lire vos horaires pour le moment.')}</p>
        ) : (
          <>
            <div className="grid grid-cols-7 gap-2">
              {JOURS_AFFICHES.map(jour => {
                const duJour = plagesDuJour(plages, jour)
                const ouvert = duJour.length > 0
                return (
                  <div
                    key={jour}
                    className={`rounded-[12px] px-2 py-2.5 text-center ${ouvert ? 'border border-[color:var(--v2-filet-fort)]' : 'bg-[color:var(--v2-filet)]'}`}
                  >
                    <span className={`block text-[13px] ${corpsFort} ${ouvert ? 'text-[color:var(--v2-color-accent)]' : 'text-[color:var(--v2-color-gris)]'}`}>{t(NOMS_COURTS[jour])}</span>
                    {ouvert
                      ? duJour.map(pl => <span key={`${pl.start_time}-${pl.end_time}`} className={`mt-1 block text-[13px] ${corps}`}>{libellePlage(pl)}</span>)
                      : <span className={`mt-1 block text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Fermé')}</span>}
                  </div>
                )
              })}
            </div>
            <Link href="/dashboard/parametres/horaires#conges" className={`ml-auto mt-3 !flex w-fit ${BOUTON_CARTE}`}>{t('+ Ajouter des congés')}</Link>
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
