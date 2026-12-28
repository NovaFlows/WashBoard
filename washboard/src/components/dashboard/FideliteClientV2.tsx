'use client'

import { useEffect, useState } from 'react'
import { corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { useT } from '@/components/i18n/I18nProvider'
import { lienWhatsAppCarte } from '@/lib/carteFideliteAcces'

// La carte de fidélité du client, dans sa fiche : où il en est, la récompense qui l'attend,
// et deux boutons pour ajouter ou retirer un tampon (un lavage payé hors WashBoard, une
// erreur…). Rien ne s'affiche si le laveur n'a pas de carte de fidélité.

type Etat = { active: boolean; progression?: number; requis?: number; disponibles?: number; phrase?: string; jeton?: string | null }

export default function FideliteClientV2({ cle, telephone, nom }: { cle: string; telephone?: string | null; nom?: string | null }) {
  const t = useT()
  const [etat, setEtat] = useState<Etat | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const adresse = `/api/clients/${encodeURIComponent(cle)}/fidelite`

  useEffect(() => {
    let annule = false
    fetch(adresse).then(r => (r.ok ? r.json() : null)).then(j => { if (!annule && j) setEtat(j) }).catch(() => {})
    return () => { annule = true }
  }, [adresse])

  async function ajuster(delta: 1 | -1) {
    setEnCours(true)
    setErreur(null)
    try {
      const res = await fetch(adresse, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ delta }) })
      const json = await res.json().catch(() => null)
      if (!res.ok) { setErreur(json?.error ?? t('La modification a échoué.')); return }
      setEtat(json)
    } catch {
      setErreur(t('La modification a échoué. Vérifiez votre connexion.'))
    } finally {
      setEnCours(false)
    }
  }

  if (!etat?.active || etat.requis === undefined) return null
  // Le laveur envoie lui-même le lien de la carte par WhatsApp : gratuit, et c'est là que ses clients le retrouveront.
  const texteCarte = etat.jeton && typeof window !== 'undefined'
    ? t('Bonjour {nom}, voici le lien de votre carte de fidélité. Gardez-le pour retrouver vos tampons à tout moment : {lien}', { nom: (nom ?? '').split(' ')[0] || '', lien: `${window.location.origin}/fidelite/${etat.jeton}` })
    : null
  const lienWhatsApp = texteCarte ? lienWhatsAppCarte(telephone, texteCarte) : null
  const bouton = `flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--v2-filet-fort)] text-[18px] ${corpsFort} disabled:opacity-40`
  return (
    <div className="mt-4 rounded-[var(--v2-radius-carte)] border border-[color:var(--v2-filet)] px-3.5 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-[14px] ${corpsFort}`}>
            {t('Fidélité ·')} {etat.progression} / {etat.requis}
            {(etat.disponibles ?? 0) > 0 && <span style={{ color: 'var(--v2-color-vert)' }}> · {etat.disponibles} {t('récompense')}{(etat.disponibles ?? 0) > 1 ? 's' : ''} {t('disponible')}{(etat.disponibles ?? 0) > 1 ? 's' : ''}</span>}
          </p>
          <p className={`mt-0.5 text-[12.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>{etat.phrase}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button type="button" onClick={() => ajuster(-1)} disabled={enCours} aria-label={t('Retirer un tampon')} className={bouton}>−</button>
          <button type="button" onClick={() => ajuster(1)} disabled={enCours} aria-label={t('Ajouter un tampon')} className={bouton}>+</button>
        </div>
      </div>
      {lienWhatsApp && (
        <a
          href={lienWhatsApp}
          target="_blank"
          rel="noopener noreferrer"
          className={`mt-3 flex min-h-11 items-center justify-center rounded-full border border-[color:var(--v2-filet-fort)] px-4 text-[14px] ${corpsFort}`}
        >
          {t('Envoyer sa carte par WhatsApp')}
        </a>
      )}
      {erreur && <p role="alert" className={`mt-2 text-[12.5px] ${corps}`} style={{ color: 'var(--v2-color-rouge)' }}>{erreur}</p>}
    </div>
  )
}
