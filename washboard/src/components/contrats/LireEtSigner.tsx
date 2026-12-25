'use client'

import { useState } from 'react'
import type { Papier } from '@/lib/contrats'
import { useT } from '@/components/i18n/I18nProvider'
import PapierContrat from './PapierContrat'
import ZoneSignature from './ZoneSignature'

export const CARTE_CLIENT = 'rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5'

/** Le client lit la feuille, signe et coche la case. Partagé par l'abonnement du particulier et le contrat d'entreprise. */
export default function LireEtSigner({ papier, nom, nomModifiable = false, bouton, accent, envoi, erreur, onSigner, children }: {
  papier: Papier; nom: string; nomModifiable?: boolean; bouton: string; accent: string; envoi: boolean; erreur: string | null
  onSigner: (s: { signature: string; nom: string; accord: true }) => void; children?: React.ReactNode
}) {
  const t = useT()
  const [entier, setEntier] = useState(false)
  const [signature, setSignature] = useState<string | null>(null)
  const [signataire, setSignataire] = useState(nom)
  const [accord, setAccord] = useState(false)
  const pret = !!signature && accord && signataire.trim().length >= 2
  return <>
    <section className={CARTE_CLIENT}>
      <h2 className="wb-booking-title mb-3!">{t('Votre contrat')}</h2>
      <div className={`relative overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-700 ${entier ? '' : 'max-h-[320px]'}`}>
        <PapierContrat papier={papier} signature={signature} signeNom={signataire.trim() || null} />
        {!entier && <div className="absolute inset-x-0 bottom-0 flex h-28 items-end justify-center bg-gradient-to-t from-white via-white/90 to-transparent pb-3">
          <button type="button" onClick={() => setEntier(true)} className="min-h-11 rounded-full bg-[#16161a] px-5 text-sm font-semibold text-white">{t('Lire en entier')}</button>
        </div>}
      </div>
    </section>
    <section className={CARTE_CLIENT}>
      {nomModifiable && <label className="mb-3 block text-sm font-medium">{t('Nom de la personne qui signe')}
        <input value={signataire} onChange={e => setSignataire(e.target.value)} maxLength={120} autoComplete="name" className="mt-1.5 h-12 w-full rounded-xl border border-zinc-300 bg-transparent px-3 text-base dark:border-zinc-700" /></label>}
      <ZoneSignature onChange={setSignature} />
      <label className="mt-4 flex cursor-pointer items-start gap-3">
        <input type="checkbox" checked={accord} onChange={e => setAccord(e.target.checked)} className="wb-booking-checkbox mt-0.5 h-5 w-5 shrink-0" style={{ accentColor: accent }} />
        <span className="text-sm leading-snug text-zinc-600 dark:text-zinc-300">{t('Moi, {nom}, j’ai lu le contrat et je l’accepte.', { nom: signataire.trim() || '…' })}</span>
      </label>
    </section>
    {children}
    {erreur && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{erreur}</p>}
    <div className="wb-booking-footer">
      {!pret && !envoi && <p className="mb-2 text-center text-xs text-zinc-500 dark:text-zinc-400">{signature ? t('Cochez la case pour accepter le contrat.') : t('Signez dans le cadre pour continuer.')}</p>}
      <button type="button" disabled={!pret || envoi} onClick={() => signature && onSigner({ signature, nom: signataire.trim(), accord: true })}
        className="wb-booking-continue" style={{ backgroundColor: pret && !envoi ? accent : undefined }}>{envoi ? t('Envoi en cours…') : bouton}</button>
    </div>
  </>
}
