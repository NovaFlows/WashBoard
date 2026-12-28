'use client'

import { useEffect } from 'react'
import { formatPrice } from '@/lib/pricing'
import { cleRepereCarte, jetonRetenuValide } from '@/lib/carteFideliteAcces'
import CarteFidelite3D from '@/components/fidelite/CarteFidelite3D'
import type { ApparenceCarte } from '@/lib/carteFidelite'
import { useT } from '@/components/i18n/I18nProvider'

/** La carte de fidélité telle que le serveur la renvoie après la réservation (`api/bookings`). */
export type FideliteDue = {
  jeton: string
  remise: number
  etat: { progression: number; requis: number; disponibles: number }
  phrase: string
  /** Absente d'une réponse antérieure à la carte en 3D : on retombe alors sur l'encart texte. */
  carte?: ApparenceCarte
  /** Tampons que rapportera cette réservation une fois terminée (un par véhicule au choix du laveur). */
  gain?: number
}

// Sur l'écran de confirmation : la récompense appliquée s'il y en a eu une, puis la carte qui
// apparaît, se retourne et dessine un tampon EN ATTENTE (option C retenue par Alexandre le
// 2026-10-18 : le vrai tampon arrive quand le laveur marque la prestation terminée, avec
// l'email « Votre tampon est arrivé »).
export default function CarteApresReservation({ fidelite }: { fidelite: FideliteDue; washerId?: string }) {
  const t = useT()
  const { etat, carte } = fidelite
  // Le client voit sa carte ici, sans forcément ouvrir sa page : on retient quand même le lien sur ce téléphone,
  // pour que « Ma carte de fidélité » apparaisse à son prochain passage sur la page du laveur.
  useEffect(() => {
    const slug = window.location.pathname.match(/^\/book\/([^/]+)/)?.[1]
    if (!slug || !jetonRetenuValide(fidelite.jeton)) return
    try { window.localStorage.setItem(cleRepereCarte(decodeURIComponent(slug)), fidelite.jeton) } catch { /* navigation privée */ }
  }, [fidelite.jeton])
  const complete = etat.disponibles > 0
  const surLaCarte = complete ? etat.requis : etat.progression
  const lien = `/fidelite/${fidelite.jeton}`
  const gain = Math.max(1, fidelite.gain ?? 1)
  // Sans cette phrase, « récompense appliquée » au-dessus d'une carte à 3 / 10 ressemble à une erreur (Alexandre, 2026-12-25).
  const origine = fidelite.remise > 0 && t('Vous aviez déjà rempli une carte : votre récompense est utilisée ici. Voici où en est votre carte suivante.')

  if (!carte) {
    return (
      <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-left text-sm leading-relaxed text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-100">
        {fidelite.remise > 0 && <p className="font-semibold">{t('Récompense fidélité appliquée : −{formatPrice}', { formatPrice: formatPrice(fidelite.remise) })}</p>}
        {origine && <p className="mt-0.5 opacity-90">{origine}</p>}
        <p className={fidelite.remise > 0 ? 'mt-1' : 'font-semibold'}>{t('Carte de fidélité : {progression} / {requis}', { progression: etat.progression, requis: etat.requis })}</p>
        <p className="mt-0.5 opacity-90">{fidelite.phrase}</p>
        <a href={lien} className="mt-2 inline-block font-semibold underline underline-offset-2">{t('Voir ma carte')}</a>
      </div>
    )
  }

  return (
    <div className="mb-5">
      {fidelite.remise > 0 && (
        <p className="mx-auto w-fit rounded-full bg-emerald-50 px-3 py-1 text-[13px] font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">{t('Récompense fidélité appliquée : −{formatPrice}', { formatPrice: formatPrice(fidelite.remise) })}</p>
      )}
      {origine && <p className="mx-auto mt-2 max-w-sm text-[13px] leading-snug text-slate-500 dark:text-slate-400">{origine}</p>}
      <div className="-mx-2">
        <CarteFidelite3D
          {...carte}
          requis={etat.requis}
          tampons={surLaCarte}
          scenario="reservation"
          nouveaux={gain}
          largeur={340}
          legende={complete ? t('Votre récompense vous attend pour la prochaine réservation') : t('+{gain} tampon{v1} dès que la prestation sera terminée', { gain, v1: gain > 1 ? 's' : '' })}
        />
      </div>
      <p className="mt-1 text-[13px] leading-snug text-slate-500 dark:text-slate-400">{fidelite.phrase}</p>
      <a href={lien} className="mt-1.5 inline-block text-[13.5px] font-semibold text-slate-900 underline underline-offset-4 dark:text-slate-100">{t('Voir ma carte')}</a>
    </div>
  )
}
