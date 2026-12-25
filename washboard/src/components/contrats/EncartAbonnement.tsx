'use client'

import { useEffect, useState } from 'react'
import { euros, type Rythme } from '@/lib/contrats'
import { useT } from '@/components/i18n/I18nProvider'

export type OffreEncart = { rythme: Rythme; prix: number; plein: number; lien: string }

const QUESTION: Record<Rythme, string> = {
  semaine: 'Et si on revenait chaque semaine ?', quinzaine: 'Et si on revenait toutes les 2 semaines ?',
  mois: 'Et si on revenait chaque mois ?', trimestre: 'Et si on revenait tous les 3 mois ?',
}

/** Après une réservation envoyée : l'abonnement du laveur, s'il en propose un. Rien ne s'affiche sinon, ni en cas d'échec. */
export default function EncartAbonnement({ bookingId, jeton, accent = '#2563eb', essai = null }: { bookingId: string; jeton: string | null; accent?: string; /** Banc d'essai seulement. */ essai?: OffreEncart | null }) {
  const t = useT()
  const [offre, setOffre] = useState<OffreEncart | null>(essai)
  useEffect(() => {
    if (!jeton) return
    let abandonne = false
    fetch(`/api/abonnement/${bookingId}?jeton=${encodeURIComponent(jeton)}`)
      .then(r => (r.ok ? r.json() : null))
      .then((d: { offre?: OffreEncart | null } | null) => { if (!abandonne && d?.offre) setOffre(d.offre) })
      .catch(() => {})
    return () => { abandonne = true }
  }, [bookingId, jeton])
  if (!offre) return null
  const prix = euros(offre.prix), plein = euros(offre.plein)
  return <section className="mb-5 rounded-xl border-2 p-4 text-left" style={{ borderColor: accent, background: `color-mix(in srgb, ${accent} 10%, transparent)` }}>
    <h3 className="text-[17px] font-bold leading-snug text-slate-900 dark:text-slate-100">{t(QUESTION[offre.rythme])}</h3>
    <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{offre.prix < offre.plein
      ? t('Le même lavage à {prix} au lieu de {plein}. Sans engagement, vous arrêtez quand vous voulez.', { prix, plein })
      : t('Le même lavage à {prix}, votre créneau est gardé. Sans engagement, vous arrêtez quand vous voulez.', { prix })}</p>
    <a href={offre.lien} className="mt-3 flex min-h-12 w-full items-center justify-center rounded-xl text-sm font-semibold text-white" style={{ background: accent }}>{t('Voir l’abonnement')}</a>
  </section>
}
