'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Pencil } from 'lucide-react'
import type { WasherNavigateur } from '@/lib/washerNavigateur'
import type { Service, ServiceCategory } from '@/types'
import { BOUTON_CARTE, BoutonLien, CartePlus, GrilleCartes } from '@/components/dashboard/plus/CartePlus'
import { useOffre } from '@/components/dashboard/OffreContext'
import LogoOutil from '@/components/dashboard/outils/LogoOutil'
import { BadgeNouveau } from '@/components/dashboard/plus/TuilesNouvelles'
import { museOuvert } from '@/lib/ia/services'
import { liaisonOuverte } from '@/lib/liaison'
import { ContenuServicesSite } from '@/components/dashboard/ServicesSite'
import { JOURS_AFFICHES, NOMS_COURTS, libellePlage, plagesDuJour, type Plage } from '@/lib/horaires'
import { formatDureeFr } from '@/lib/pricing'
import { SITE_URL_FALLBACK } from '@/lib/plan'
import { prixListe, resumeTypes } from '@/lib/prestationForm'
import { prestationsSelonLeType, estReservable } from '@/lib/prestation'
import { prestationSurDevis } from '@/lib/surDevis'
import { devisEnLigneOuvert } from '@/lib/demandesDevis'
import { useT } from '@/components/i18n/I18nProvider'
import { corps, corpsFort } from '@/components/dashboard/typographieV2'
import { lienReservationPublic } from '@/lib/slug'

// Onglet « Ma page » de Plus sur ordinateur (étape 2 de la piste H, 2026-12-27) : une page de
// cartes — Mon lien, Prestations et prix, Horaires, Zone, Liens par réseau. Les cartes montrent
// l'essentiel avec les vraies données ; « Modifier » ouvre l'écran détaillé qui existait déjà.
// Une donnée qui n'a pas pu être lue (`undefined`) laisse la carte sans chiffre, jamais un faux zéro.

export type PrestationResume = Pick<Service, 'id' | 'name' | 'price' | 'duration_minutes' | 'en_veille' | 'vehicle_types' | 'vehicle_price_overrides' | 'category_id'>
export type CategorieResume = Pick<ServiceCategory, 'id' | 'name' | 'types'>

type Props = {
  washer: WasherNavigateur
  prestations?: PrestationResume[]
  /** Catégories (Voiture, Canapé…) ; `undefined` si la lecture a échoué. */
  categories?: CategorieResume[]
  plages?: Plage[]
}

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

export default function PlusMaPageBureau({ washer, prestations, categories, plages }: Props) {
  const t = useT()
  const { etat, copier } = useCopie()
  const { peut } = useOffre()
  const outils = liaisonOuverte(washer.slug) && peut('facturation')
  const lien = lienReservationPublic(washer.slug, SITE_URL_FALLBACK)
  const lienCourt = lien.replace(/^https?:\/\//, '')
  const libelleCopie = (cle: string, repos: string) => etat === cle ? t('Copié') : etat === `echec:${cle}` ? t('Copie impossible') : repos

  const zone = washer.zone_config
  // Même règle que l'écran Prestations : allumé tant que le laveur ne l'a pas éteint.
  const typeDemande = washer.demander_type_vehicule !== false
  // Même règle que la liste de l'écran Prestations : une prestation sans aucun prix se dit « Sur devis »
  // chez un laveur à qui les demandes de devis sont ouvertes, jamais « 0 € » (Alexandre, 2026-12-29).
  const avecDevis = devisEnLigneOuvert(washer.slug)
  // Les prestations rangées par catégorie (ordre des catégories), puis celles qui n'en ont pas.
  const groupes: { id: string; nom: string; prestations: PrestationResume[] }[] = [
    ...(categories ?? []).map(c => ({ id: c.id, nom: c.name, prestations: (prestations ?? []).filter(p => p.category_id === c.id) })),
  ]
  const sansCategorie = (prestations ?? []).filter(p => !(categories ?? []).some(c => c.id === p.category_id))
  if (sansCategorie.length > 0) groupes.push({ id: 'sans-categorie', nom: t('Sans catégorie'), prestations: sansCategorie })

  const ouiNon = (v: boolean) => v ? t('Oui') : t('Non')
  const reglages: { label: string; valeur: string }[] = [
    { label: t('Type de véhicule'), valeur: ouiNon(typeDemande) },
    ...(typeDemande ? [
      { label: t('Recherche par marque et modèle'), valeur: ouiNon(washer.recherche_voiture === true) },
      { label: t('Silhouette du véhicule'), valeur: washer.silhouettes_vehicules === false ? t('Non') : washer.silhouettes_couleur === true ? t('En couleur') : t('En gris') },
    ] : []),
    { label: t('Plusieurs prestations par réservation'), valeur: ouiNon(washer.plusieurs_prestations === true) },
    { label: t('Prise électrique'), valeur: ouiNon(washer.besoin_prise === true) },
    { label: t('Point d’eau'), valeur: ouiNon(washer.besoin_eau === true) },
  ]

  return (
    <GrilleCartes>
      {/* Alexandre (2026-12-29) : Mes catégories dans la place libre à droite de Mon lien et Ma zone.
          Trois colonnes dès que la page est assez large ; sinon les catégories passent dessous, sur
          toute la largeur, pour ne jamais laisser une demi-rangée vide. */}
      <div className="@container col-span-full">
      <div className="grid grid-cols-1 items-stretch gap-4 @min-[700px]:grid-cols-2 @min-[1100px]:grid-cols-3">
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

      {/* Tuiles compactes (nom + nombre de prestations, les types au survol) pour garder la hauteur
          de Mon lien et Ma zone. Chaque tuile ouvre sa fenêtre par-dessus Plus et y ramène. */}
      <CartePlus
        demi
        empile
        id="categories"
        className="@min-[700px]:col-span-2 @min-[1100px]:col-span-1"
        titre={t('Mes catégories')}
        sousTitre={t('Rangez vos prestations : Voiture, Canapé… et leurs types.')}
        ajout={categories === undefined ? undefined : { href: `${LISTE_PRESTATIONS}&categorie=nouvelle`, label: t('+ Ajouter une catégorie') }}
      >
        {categories === undefined ? (
          <p className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Impossible de lire vos catégories pour le moment.')}</p>
        ) : categories.length === 0 ? (
          <p className={`text-[13.5px] ${corps}`}>{t('Créez d’abord une catégorie : elle liste ce que vos clients peuvent choisir (Voiture avec Citadine, Berline, SUV…).')}</p>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-2">
            {categories.map(c => {
              const nb = (prestations ?? []).filter(p => p.category_id === c.id).length
              const types = c.types.length === 0 ? t('Aucun type') : resumeTypes({ vehicle_types: c.types.map(ty => ty.id) }, c, c.types.length)
              return (
                <li key={c.id} className="min-w-0">
                  <Link
                    href={`${LISTE_PRESTATIONS}&categorie=${c.id}`}
                    aria-label={t('Modifier la catégorie {name}', { name: c.name })}
                    title={types}
                    className={TUILE}
                  >
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-[14.5px] ${corpsFort}`}>{c.name}</span>
                      <span className={`block truncate text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
                        {prestations === undefined ? types : nb === 0 ? t('Aucune prestation') : nb === 1 ? t('1 prestation') : t('{n} prestations', { n: nb })}
                      </span>
                    </span>
                    <Pencil size={15} strokeWidth={2} className="shrink-0 text-[color:var(--v2-color-accent)]" aria-hidden />
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </CartePlus>
      </div>
      </div>

      {/* Avant la longue liste des prestations, pour rester visible sans défiler. */}
      {outils && <CartePlus demi empile eclairee id="outils" titre={t('Mes outils')} etiquette={<BadgeNouveau />} sousTitre={t('Branchez ce que vous utilisez déjà. Rien n’est obligatoire.')}>
        <div className="flex flex-wrap gap-2.5">{(['muse', 'claude', 'chatgpt', 'instagram', 'tiktok', 'google', 'google-agenda', 'make'] as const).filter(id => id !== 'muse' || museOuvert(washer.slug)).map(id => <LogoOutil key={id} id={id} />)}</div>
        <div className="mt-5"><BoutonLien href="/dashboard/parametres/outils" principal>{t('Voir mes outils')}</BoutonLien></div>
      </CartePlus>}

      <CartePlus demi={outils} empile={outils} eclairee id="site" titre={t('Votre site internet')} etiquette={<BadgeNouveau />} sousTitre={t('Y mettre la réservation, ou créer le vôtre')}>
        <ContenuServicesSite bureau />
      </CartePlus>

      <CartePlus id="prestations" titre={t('Mes prestations et prix')} sousTitre={t('Ce que vos clients peuvent réserver.')}>
        {prestations === undefined ? (
          <p className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Impossible de lire vos prestations pour le moment.')}</p>
        ) : prestations.length === 0 ? (
          <p className={`text-[13.5px] ${corps}`}>{t('Aucune prestation pour l’instant : vos clients ne peuvent pas encore réserver.')}</p>
        ) : (
          <div className="space-y-6">
            {groupes.map(g => (
              <section key={g.id} aria-label={g.nom}>
                {/* Alexandre (2026-12-29) : titres de catégorie plus grands, en noir, pour bien séparer les groupes. */}
                <h3 className={`flex items-baseline gap-2 border-b border-[color:var(--v2-filet-fort)] pb-2 text-[16.5px] ${corpsFort} tracking-tight`}>
                  <span className="min-w-0 truncate">{g.nom}</span>
                  <span className={`shrink-0 text-[14px] ${corps} text-[color:var(--v2-color-gris)]`}>· {g.prestations.length}</span>
                </h3>
                {g.prestations.length === 0 ? (
                  <p className={`py-3 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Aucune prestation dans cette catégorie.')}</p>
                ) : (
                  <ul>
                    {g.prestations.map(p => <LignePrestation key={p.id} p={p} typeDemande={typeDemande} avecDevis={avecDevis} />)}
                  </ul>
                )}
              </section>
            ))}
          </div>
        )}
        {/* Sans catégorie, l'écran Prestations n'ouvre pas la fiche : on ne propose pas un bouton qui ne fait rien. */}
        {prestations !== undefined && categories?.length !== 0 && (
          <div className="mt-4 flex">
            <Link href={`${LISTE_PRESTATIONS}&ajouter=1`} className={`ml-auto ${BOUTON_CARTE}`}>{t('+ Ajouter une prestation')}</Link>
          </div>
        )}
      </CartePlus>

      {/* Alexandre (2026-12-29) : « Modifier » ouvre une fenêtre avec tous les réglages (prise et point
          d'eau compris), plus l'ancien écran Prestations. Six valeurs : deux rangées pleines de trois. */}
      <CartePlus id="reglages-reservation" titre={t('Réglages de réservation')} sousTitre={t('Ce que vos clients choisissent en réservant.')} action={{ href: `${LISTE_PRESTATIONS}&reglages=1`, label: t('Modifier') }}>
        <div className={`grid gap-3 ${reglages.length % 3 === 0 ? 'grid-cols-3' : 'grid-cols-2'}`}>
          {reglages.map(r => <Valeur key={r.label} label={r.label} valeur={r.valeur} />)}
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

const TUILE = 'flex h-full items-center gap-2 rounded-[12px] border border-[color:var(--v2-filet-fort)] px-3 py-2 transition-colors hover:bg-[color:var(--v2-filet)]'

/** Une ligne de prestation : toute la ligne ouvre sa fiche. « Sur devis » plutôt que « 0 € », comme la liste de l'écran Prestations. */
function LignePrestation({ p, typeDemande, avecDevis }: { p: PrestationResume; typeDemande: boolean; avecDevis: boolean }) {
  const t = useT()
  const reservable = estReservable(p)
  const prix = prixListe(!typeDemande && reservable ? prestationsSelonLeType([p], { demander_type_vehicule: false })[0] : p)
  const surDevis = avecDevis && prestationSurDevis(p)
  const alerte = !reservable ? { texte: t('Invisible pour vos clients : aucun type'), couleur: 'var(--v2-color-rouge)' }
    : p.en_veille ? { texte: t('En veille : vos clients ne la voient pas'), couleur: 'var(--v2-color-ambre)' }
    : null
  return (
    <li className="border-t border-[color:var(--v2-filet)] first:border-t-0">
      <Link
        href={`${LISTE_PRESTATIONS}&modifier=${p.id}`}
        aria-label={t('Modifier {name}', { name: p.name })}
        className="-mx-2 flex min-h-[46px] items-center gap-4 rounded-[10px] px-2 py-1.5 hover:bg-[color:var(--v2-filet)]"
      >
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-[14px] ${corps}`}>{p.name}</span>
          {alerte && (
            <span className={`mt-0.5 flex items-center gap-1.5 text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>
              <span className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: alerte.couleur }} aria-hidden />
              {alerte.texte}
            </span>
          )}
        </span>
        <span className={`w-16 shrink-0 text-right text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{formatDureeFr(p.duration_minutes)}</span>
        <span className={`w-[92px] shrink-0 text-right text-[14px] ${corpsFort} tabular-nums`}>
          {prix.des && !surDevis && <span className={`mr-1 text-[11.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('dès')}</span>}
          {surDevis ? t('Sur devis') : prix.montant}
        </span>
        <span className={`w-16 shrink-0 text-right text-[13px] ${corpsFort} text-[color:var(--v2-color-accent)]`} aria-hidden>{t('Modifier')}</span>
      </Link>
    </li>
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
