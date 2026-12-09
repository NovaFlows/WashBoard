'use client'

import { useState } from 'react'
import { libelleCode, type CodeApplique } from '@/lib/codesPromo'
import { useT } from '@/components/i18n/I18nProvider'

// « J'ai un code promo » sur la page de réservation (lib/codesPromo.ts) : replié par défaut. Le client tape son code, le
// serveur dit s'il vaut (api/codes-promo/verifier) ; le prix, lui, est recalculé à l'enregistrement.

export default function ChampCodePromo({ washerId, serviceId, prix, telephone, applique, onChange }: {
  washerId: string
  serviceId: string | null | undefined
  /** Prix de la prestation et de ses options, sur lequel porte la remise. */
  prix: number
  /** Téléphone tapé (le code ne sert qu'une fois par numéro). */
  telephone: string
  applique: CodeApplique | null
  onChange: (code: CodeApplique | null) => void
}) {
  const t = useT()
  const [ouvert, setOuvert] = useState(false)
  const [saisie, setSaisie] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [verifie, setVerifie] = useState(false)

  async function appliquer() {
    setErreur(null)
    if (!saisie.trim()) return
    if (!telephone.trim()) { setErreur(t('Indiquez d’abord votre numéro de téléphone.')); return }
    setVerifie(true)
    try {
      const r = await fetch('/api/codes-promo/verifier', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ washer_id: washerId, code: saisie, telephone, service_id: serviceId ?? null, prix }),
      })
      const json = await r.json().catch(() => null)
      if (r.ok && json?.valide) {
        onChange({ code: json.code, type_remise: json.type_remise, valeur: Number(json.valeur), service_ids: json.service_ids ?? null })
        setSaisie('')
      } else {
        setErreur(typeof json?.raison === 'string' ? t(json.raison) : t('Impossible de vérifier ce code pour le moment. Réessayez dans un instant.'))
      }
    } catch {
      setErreur(t('Impossible de vérifier ce code pour le moment. Réessayez dans un instant.'))
    } finally {
      setVerifie(false)
    }
  }

  if (applique) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-600/40 px-3 py-2.5 text-sm">
        <span className="font-semibold text-emerald-700 dark:text-emerald-400">{t('Code {code} : {remise}', { code: applique.code, remise: libelleCode(applique) })}</span>
        <button type="button" onClick={() => onChange(null)} className="text-xs text-zinc-500 underline underline-offset-2">{t('Retirer')}</button>
      </div>
    )
  }

  if (!ouvert) {
    return <button type="button" onClick={() => setOuvert(true)} className="text-sm underline underline-offset-2 cursor-pointer py-1">{t('J’ai un code promo')}</button>
  }

  return (
    <div>
      <label className="block text-sm font-medium mb-2" htmlFor="booking-code-promo">{t('Code promo')}</label>
      <div className="flex gap-2">
        <input id="booking-code-promo" value={saisie} onChange={e => setSaisie(e.target.value)} autoCapitalize="characters" autoComplete="off" maxLength={60}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void appliquer() } }}
          className="w-full min-h-12 border border-zinc-300 dark:border-zinc-700 rounded-xl px-3 py-3 bg-white dark:bg-zinc-900 outline-none focus:border-zinc-500 uppercase" />
        <button type="button" onClick={appliquer} disabled={verifie || !saisie.trim()} className="shrink-0 min-h-12 rounded-xl border border-zinc-300 dark:border-zinc-700 px-4 text-sm font-semibold disabled:opacity-40">
          {verifie ? t('Vérification…') : t('Appliquer')}
        </button>
      </div>
      {erreur && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{erreur}</p>}
    </div>
  )
}
