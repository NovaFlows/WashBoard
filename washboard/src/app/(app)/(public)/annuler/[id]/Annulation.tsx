'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useT } from '@/components/i18n/I18nProvider'
import type { RaisonRefus, SituationAcompte } from '@/lib/annulationClient'

type Props =
  | { etat: 'invalide' }
  | {
      etat: 'ok' | RaisonRefus
      id: string
      jeton: string
      laveur: string
      telephone: string | null
      prestation: string
      quand: string
      acompte: SituationAcompte
      lienReservation: string | null
    }

const BOUTON = 'flex min-h-12 w-full items-center justify-center rounded-2xl px-4 text-[15px] font-semibold active:scale-[.98] disabled:opacity-40'

export default function Annulation(props: Props) {
  const t = useT()
  const [etat, setEtat] = useState<'attente' | 'envoi' | 'fait' | 'erreur'>('attente')

  if (props.etat === 'invalide') {
    return (
      <Cadre titre={t('Annuler ma réservation')}>
        <p className="text-[15px] text-[#6B6B76] dark:text-[#9A9AA4]">{t('Ce lien n’est pas valide. Utilisez le lien de votre e-mail de réservation.')}</p>
      </Cadre>
    )
  }

  const { id, jeton, laveur, telephone, prestation, quand, acompte, lienReservation } = props

  async function annuler() {
    setEtat('envoi')
    try {
      const r = await fetch(`/api/bookings/${id}/annuler?j=${encodeURIComponent(jeton)}`, { method: 'POST' })
      // 409 : déjà annulée entre-temps (autre clic, ou le laveur) : le résultat est celui que le client voulait.
      setEtat(r.ok || r.status === 409 ? 'fait' : 'erreur')
    } catch {
      setEtat('erreur')
    }
  }

  const contact = telephone
    ? t('Contactez {name} au {phone}.', { name: laveur, phone: telephone })
    : t('Contactez directement {name}.', { name: laveur })

  const phraseAcompte = acompte.cas === 'perdu'
    ? t('L’acompte de {montant} € que vous avez versé ne sera pas remboursé.', { montant: acompte.montant })
    : acompte.cas === 'rembourse'
      ? t('L’acompte de {montant} € que vous avez versé vous sera remboursé : {name} vous recontactera pour cela.', { montant: acompte.montant, name: laveur })
      : null

  const refus: Record<RaisonRefus, string> = {
    annulee: t('Cette réservation est déjà annulée.'),
    terminee: t('Ce rendez-vous est déjà passé ou terminé : il ne peut plus être annulé.'),
    passee: t('Ce rendez-vous est déjà passé ou terminé : il ne peut plus être annulé.'),
    trop_tard: t('Il reste moins de 24 h avant votre rendez-vous : il ne peut plus être annulé ici. {contact}', { contact }),
  }

  return (
    <Cadre titre={etat === 'fait' ? t('Réservation annulée') : t('Annuler ma réservation')}>
      <p className="text-[13px] font-medium text-[#6B6B76] dark:text-[#9A9AA4]">{laveur}</p>
      <div className="mt-3 rounded-2xl border border-[#E4E2DE] bg-white p-4 text-[15px] leading-snug dark:border-[#2A2A30] dark:bg-[#17171B]">
        <p className="font-semibold">{prestation}</p>
        <p className="mt-1 text-[#6B6B76] dark:text-[#9A9AA4]">{quand}</p>
      </div>

      {etat === 'fait' ? (
        <>
          <p className="mt-5 text-[15px]">{t('Votre réservation est annulée. {name} en a été prévenu.', { name: laveur })}</p>
          {phraseAcompte && <p className="mt-3 text-[15px] font-medium">{phraseAcompte}</p>}
          {lienReservation && <Link href={lienReservation} className={`${BOUTON} mt-6 bg-[#16161A] text-white dark:bg-white dark:text-[#16161A]`}>{t('Réserver un autre créneau')}</Link>}
        </>
      ) : props.etat !== 'ok' ? (
        <p className="mt-5 text-[15px]">{refus[props.etat]}</p>
      ) : (
        <>
          <p className="mt-5 text-[15px] text-[#6B6B76] dark:text-[#9A9AA4]">{t('Vous pouvez annuler jusqu’à 24 h avant le rendez-vous. Le créneau sera libéré.')}</p>
          {phraseAcompte && <p className="mt-3 rounded-2xl bg-[#F0EEEA] p-4 text-[15px] font-medium leading-snug dark:bg-[#222228]">{phraseAcompte}</p>}
          <button type="button" onClick={annuler} disabled={etat === 'envoi'} className={`${BOUTON} mt-6 bg-[#16161A] text-white dark:bg-white dark:text-[#16161A]`}>
            {etat === 'envoi' ? t('Un instant…') : t('Oui, annuler ma réservation')}
          </button>
          {etat === 'erreur' && <p role="alert" className="mt-3 text-sm text-[color:var(--v2-color-rouge)]">{t('Impossible d’annuler pour le moment. Réessayez dans un instant. {contact}', { contact })}</p>}
        </>
      )}
    </Cadre>
  )
}

function Cadre({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-[#F6F5F3] px-4 pb-12 pt-10 text-[#16161A] [font-family:var(--font-archivo)] dark:bg-[#0E0E11] dark:text-[#F3F3F5]">
      <div className="mx-auto max-w-md">
        <h1 className="mb-1 text-[30px] font-bold leading-[1.05] tracking-[-0.03em] [font-stretch:112%]">{titre}</h1>
        {children}
      </div>
    </main>
  )
}
