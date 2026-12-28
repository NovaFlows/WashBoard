'use client'

import Link from 'next/link'
import { corpsFort } from '@/components/dashboard/FeuilleV2'
import { PastilleNombre } from '@/components/dashboard/PastilleNombre'
import { useSupportBadges } from '@/components/dashboard/SupportBadgesContext'
import { useT } from '@/components/i18n/I18nProvider'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import type { GenreDocument } from '@/lib/documents'

const DOCUMENTS = '/dashboard/chiffres/documents'

/** L'onglet ordinateur vit dans l'adresse : recharger la page ou revenir des contrats retombe au bon endroit. */
export const adresseOnglet = (genre: GenreDocument) => (genre === 'facture' ? `${DOCUMENTS}?onglet=factures` : DOCUMENTS)

/** Les volets de l'écran « Documents ».
 *
 *  Téléphone : « Devis et factures » et « Contrats » (Alexandre, 2026-12-25 : la ligne « Contrats » isolée dans « Plus » ne lui
 *  plaisait pas). Ordinateur : Devis, Factures, Contrats (Yanis, 2026-12-28) — la ligne « Devis » du menu ouvrait le même
 *  écran que « Documents ». `replace` : la flèche de retour ramène à « Plus », pas à l'autre volet. */
export default function OngletsDocuments({ actif, contrats = true, onChoisir }: {
  actif: GenreDocument | 'contrats'
  contrats?: boolean
  /** Déjà sur l'écran Documents : change d'onglet sans recharger la page. */
  onChoisir?: (genre: GenreDocument) => void
}) {
  const t = useT()
  const grandEcran = useGrandEcran()
  const { devisATraiter } = useSupportBadges()
  const onglets: { cle: string; nom: string; href: string; ouvert: boolean; genre?: GenreDocument }[] = grandEcran
    ? [
        { cle: 'devis', nom: t('Devis'), href: adresseOnglet('devis'), ouvert: actif === 'devis', genre: 'devis' },
        { cle: 'facture', nom: t('Factures'), href: adresseOnglet('facture'), ouvert: actif === 'facture', genre: 'facture' },
      ]
    : [{ cle: 'documents', nom: t('Devis et factures'), href: DOCUMENTS, ouvert: actif !== 'contrats' }]
  if (contrats) onglets.push({ cle: 'contrats', nom: t('Contrats'), href: '/dashboard/chiffres/contrats', ouvert: actif === 'contrats' })

  return <nav aria-label={t('Documents')} className={`mb-1 grid max-w-md gap-1 rounded-[14px] bg-[color:var(--v2-filet)] p-1 ${onglets.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
    {onglets.map(({ cle, nom, href, ouvert, genre }) =>
      <Link key={cle} href={href} replace aria-current={ouvert ? 'page' : undefined}
        onNavigate={genre && onChoisir ? e => { e.preventDefault(); onChoisir(genre) } : undefined}
        className={`flex min-h-11 items-center justify-center gap-1.5 rounded-[11px] px-2 text-center text-[14px] leading-tight ${corpsFort} ${ouvert ? 'bg-[color:var(--v2-color-surface)] shadow-[0_1px_3px_rgba(0,0,0,0.12)]' : 'text-[color:var(--v2-color-gris)]'}`}>
        {nom}{cle === 'devis' && <PastilleNombre n={devisATraiter} />}
      </Link>)}
  </nav>
}
