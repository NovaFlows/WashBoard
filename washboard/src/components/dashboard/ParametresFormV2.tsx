'use client'

import { DiagnosticPwa } from '@/components/dashboard/DiagnosticPwa'
import type { WasherNavigateur } from '@/lib/washerNavigateur'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import ListeReglagesV2 from '@/components/dashboard/ListeReglagesV2'
import ApercuPageV2 from '@/components/dashboard/ApercuPageV2'
import { PLAN_LABELS, SITE_URL_FALLBACK } from '@/lib/plan'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { infosFacturationManquantes } from '@/lib/facture'
import { useT } from '@/components/i18n/I18nProvider'
import { police, corps, corpsFort } from '@/components/dashboard/typographieV2'
import { CarteListe } from '@/components/dashboard/ListeV2'

export { Chevron, NonLus, Ligne, LIGNE_SELECTIONNEE, CarteListe, TitreSection, FilAriane } from '@/components/dashboard/ListeV2'

// « Plus » — refonte 2026, passe 6. Présentation v2 de l'écran de réglages.
// Planche `project/Reglages.dc.html` de la maquette.
//
// Différence de FOND avec l'ancien écran (deux onglets, un formulaire géant) :
// ici, un menu — « rangé par fréquence : de temps en temps / une fois / mon
// compte » (`.claude/agents/refonte.md`, « L'architecture : 5 destinations »).
// Chaque ligne renvoie vers un écran qui a déjà sa route. Aucune requête ni
// aucun calcul n'est dupliqué ici : cet écran est un sommaire, pas une
// nouvelle source de vérité.
//
// « Plus » porte ce que ni la barre du bas ni Chiffres n'atteignent : le
// guide, et pour l'équipe l'outil interne « Support » avec son compteur. Le
// compteur de messages non lus de l'assistance est porté par la ligne « Aide
// et assistance ».

type Props = {
  washer: WasherNavigateur
  /** Nombre de prestations, déjà compté côté serveur pour la barre
   *  d'avancement de `/dashboard/parametres` (voir page.tsx) — réutilisé tel
   *  quel, aucune requête ajoutée. `undefined` si le comptage a échoué : la
   *  ligne affiche alors son libellé sans le nombre plutôt qu'un zéro inventé. */
  servicesCount?: number
  /** Phrase de résumé des horaires (`resumeHoraires`, lib/horaires.ts), calculée par
   *  la page à partir d'une lecture de `availabilities`. `undefined` si la lecture
   *  a échoué : la ligne s'affiche alors sans valeur, jamais avec un « Aucun
   *  horaire » inventé. */
  resumeHoraires?: string
}

// Page « Plus » sur ordinateur (refonte du 2026-12-24, Yanis : « trop fouillis, on s'y perd »,
// piste B de la maquette « Refonte de la page Plus (ordinateur) ») : à gauche le sous-menu
// (`ListeReglagesV2`, la même colonne de 320px que sur chaque écran qui ouvre un réglage), à
// droite ce que la ligne allumée « Page de réservation » ouvre : l'aperçu de la page, son lien à
// copier, l'offre actuelle et les deux gestes qui en partent (voir la page, régler son apparence).
// Sur téléphone, rien ne change : la liste en tuiles, seule.
//
// La vignette garde sa largeur de 380px (`ApercuPageV2` : un rendu à proportions fixes) ; le bloc
// d'infos passe dessous quand la place manque (`flex-wrap`, plancher de 300px).
export default function ParametresFormV2({ washer, servicesCount, resumeHoraires }: Props) {
  const t = useT()
  const grandEcran = useGrandEcran()
  const facturationIncomplete = infosFacturationManquantes(washer).length > 0
  const [copie, setCopie] = useState<'ok' | 'echec' | null>(null)
  const minuterie = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (minuterie.current) clearTimeout(minuterie.current) }, [])
  const lienComplet = `${SITE_URL_FALLBACK}/book/${washer.slug}`
  async function copierLien() {
    let ok = true
    try { await navigator.clipboard.writeText(lienComplet) } catch { ok = false }
    setCopie(ok ? 'ok' : 'echec')
    if (minuterie.current) clearTimeout(minuterie.current)
    minuterie.current = setTimeout(() => setCopie(null), 2500)
  }

  const liste = (
    <ListeReglagesV2
      nom={washer.name}
      slug={washer.slug}
      brandColor={washer.brand_color}
      plan={washer.plan}
      grandfathered={washer.grandfathered}
      servicesCount={servicesCount}
      resumeHoraires={resumeHoraires}
      facturationIncomplete={facturationIncomplete}
      selection={null}
    />
  )

  if (!grandEcran) {
    return (
      <div className={`max-w-3xl mx-auto space-y-6 ${police}`}>
        {liste}
        <DiagnosticPwa />
      </div>
    )
  }

  return (
    <div className={`space-y-6 ${police}`}>
      <div className="flex items-start gap-6">
        {/* `sticky` : la liste reste visible pendant qu'on fait défiler la droite (voir ClientsViewV2.tsx). */}
        <div className="sticky top-0 w-[320px] shrink-0 max-h-[calc(100vh-60px)] overflow-y-auto">
          {liste}
        </div>
        <div className="min-w-0 max-w-[820px] flex-1">
          <h2 className={`text-[22px] ${corpsFort} tracking-tight`}>{t('Page de réservation')}</h2>
          <p className={`mt-1 max-w-[560px] text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
            {t('C’est ce que voient vos clients quand ils réservent. Le logo, les couleurs et le message se règlent dans « Apparence de ma page ».')}
          </p>

          <div className="mt-5 flex flex-wrap items-start gap-x-8 gap-y-5">
            <div className="basis-[380px] max-w-full">
              <ApercuPageV2
                nom={washer.name}
                logoUrl={washer.logo_url ?? null}
                message={washer.welcome_message ?? null}
                couleur={washer.brand_color ?? null}
                fond={washer.background_theme ?? null}
              />
            </div>

            <div className="min-w-[300px] max-w-[400px] flex-1 space-y-4">
              <CarteListe>
                <div className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Lien')}</span>
                    <span className={`block truncate text-[14px] ${corpsFort}`}>{lienComplet.replace(/^https?:\/\//, '')}</span>
                  </span>
                  <button type="button" onClick={copierLien} className={`h-9 shrink-0 rounded-[10px] border border-[color:var(--v2-filet-fort)] px-3 text-[13px] ${corpsFort} hover:bg-[color:var(--v2-filet)]`}>
                    {copie === 'ok' ? t('Lien copié.') : copie === 'echec' ? t('Copie impossible') : t('Copier')}
                  </button>
                </div>
                <div className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Offre actuelle')}</span>
                    <span className={`block text-[14px] ${corpsFort}`}>{washer.grandfathered ? t('Accès complet') : PLAN_LABELS[washer.plan]}</span>
                  </span>
                  <Link href="/dashboard/abonnement" className={`shrink-0 text-[13px] ${corpsFort}`} style={{ color: 'var(--v2-color-accent)' }}>{t('Gérer')}</Link>
                </div>
              </CarteListe>

              <div className="flex flex-wrap gap-2.5">
                <a href={`/book/${washer.slug}`} className={`inline-flex h-11 items-center rounded-xl px-4 text-[14px] ${corpsFort} text-white`} style={{ background: 'var(--v2-color-accent)' }}>
                  {t('Voir ma page')}
                </a>
                <Link href="/dashboard/parametres/apparence" className={`inline-flex h-11 items-center rounded-xl border border-[color:var(--v2-filet-fort)] px-4 text-[14px] ${corpsFort} hover:bg-[color:var(--v2-filet)]`}>
                  {t('Apparence de ma page')}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      <DiagnosticPwa />
    </div>
  )
}
