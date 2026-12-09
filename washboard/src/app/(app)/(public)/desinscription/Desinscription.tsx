'use client'

import { useState } from 'react'
import { useT } from '@/components/i18n/I18nProvider'

export default function Desinscription({ email, jeton }: { email: string | null; jeton: string | null }) {
  const t = useT()
  const [etat, setEtat] = useState<'attente' | 'envoi' | 'fait' | 'erreur'>('attente')

  async function confirmer() {
    if (!email || !jeton) return
    setEtat('envoi')
    try {
      const r = await fetch(`/api/desinscription?e=${encodeURIComponent(email)}&t=${encodeURIComponent(jeton)}`, { method: 'POST' })
      setEtat(r.ok ? 'fait' : 'erreur')
    } catch {
      setEtat('erreur')
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 px-5 py-10 [font-family:var(--font-archivo)] text-[color:var(--v2-color-encre)]">
      <h1 className="text-[26px] leading-tight font-semibold">{t('Se désinscrire des offres')}</h1>
      {!email ? (
        <p className="text-[15px] text-[color:var(--v2-color-gris)]">{t('Ce lien n’est pas valide. Utilisez le lien en bas du message que vous avez reçu.')}</p>
      ) : etat === 'fait' ? (
        <p className="text-[15px]">{t('C’est fait : {email} ne recevra plus d’offres des laveurs WashBoard. Vos confirmations et rappels de rendez-vous continueront d’arriver.', { email })}</p>
      ) : (
        <>
          <p className="text-[15px] text-[color:var(--v2-color-gris)]">{t('Vous ne recevrez plus les offres des laveurs WashBoard sur {email}. Vos confirmations et rappels de rendez-vous ne sont pas concernés.', { email })}</p>
          <button type="button" onClick={confirmer} disabled={etat === 'envoi'}
            className="min-h-[50px] rounded-[var(--v2-radius-bouton)] bg-[color:var(--v2-color-accent)] px-4 text-base font-semibold text-[color:var(--v2-color-sur-accent)] disabled:opacity-40">
            {etat === 'envoi' ? t('Un instant…') : t('Me désinscrire')}
          </button>
          {etat === 'erreur' && <p role="alert" className="text-sm text-[color:var(--v2-color-rouge)]">{t('Impossible de vous désinscrire pour le moment. Réessayez dans un instant.')}</p>}
        </>
      )}
    </main>
  )
}
