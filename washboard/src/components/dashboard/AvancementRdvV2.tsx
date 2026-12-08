'use client'

import { useState } from 'react'
import { Check, MapPin } from 'lucide-react'
import { BOUTON, corps, corpsFort, PRESSION } from '@/components/dashboard/FeuilleV2'
import { useLocale, useT } from '@/components/i18n/I18nProvider'
import { etatAvancement, formaterDuree } from '@/lib/avancementRdv'
import type { Booking } from '@/components/dashboard/calendrierTypes'

// Avancement d'un rendez-vous sur le terrain (offre Business).
//  - Côté laveur (agenda en lecture seule) : « Je suis arrivé », puis « Lavage terminé ». Le manager est prévenu à chaque
//    étape (notification sur son téléphone, bandeau sur son ordinateur) et la durée réelle du lavage est gardée.
//  - Côté manager : seulement ce qui s'est passé (arrivé à…, terminé à…, durée), rien à saisir.
// Sans suivi (rendez-vous pas encore commencé) le manager ne voit rien : aucune ligne vide dans sa fiche.

/** Émis après chaque étape réussie : { id: rendez-vous, champs: nouvel état }. L'agenda met son rendez-vous à jour. */
export const EVENEMENT_AVANCEMENT = 'washboard:avancement'

type Etat = { arrivee_at: string | null; lavage_termine_at: string | null; duree_lavage_min: number | null }

export default function AvancementRdvV2({ rdv, employe }: { rdv: Booking; employe: boolean }) {
  const t = useT()
  const loc = useLocale()
  const [etat, setEtat] = useState<Etat>({
    arrivee_at: rdv.arrivee_at ?? null,
    lavage_termine_at: rdv.lavage_termine_at ?? null,
    duree_lavage_min: rdv.duree_lavage_min ?? null,
  })
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const avancement = etatAvancement(etat)
  const heure = (iso: string) => new Date(iso).toLocaleTimeString(loc, { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

  // Le manager ne voit que ce qui a eu lieu ; le laveur d'un rendez-vous annulé n'a plus rien à signaler.
  if (!employe && avancement === 'attendu') return null
  if (employe && rdv.status === 'cancelled') return null

  async function signaler(etape: 'arrive' | 'termine') {
    if (enCours) return
    setEnCours(true); setErreur(null)
    try {
      const r = await fetch(`/api/employe/rdv/${rdv.id}/avancement`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ etape }),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) { setErreur(typeof j.error === 'string' ? t(j.error) : t('Action impossible, réessayez.')); return }
      const suivant: Etat = {
        arrivee_at: j.arrivee_at ?? etat.arrivee_at,
        lavage_termine_at: j.lavage_termine_at ?? etat.lavage_termine_at,
        duree_lavage_min: j.duree_lavage_min ?? etat.duree_lavage_min,
      }
      setEtat(suivant)
      window.dispatchEvent(new CustomEvent(EVENEMENT_AVANCEMENT, { detail: { id: rdv.id, champs: suivant } }))
    } catch {
      setErreur(t('Action impossible, réessayez.'))
    } finally { setEnCours(false) }
  }

  return (
    <div className="mt-3 space-y-2">
      {avancement !== 'attendu' && etat.arrivee_at && (
        <p className={`flex items-center gap-1.5 text-[13.5px] ${corps}`}>
          <MapPin size={15} strokeWidth={2} aria-hidden className="shrink-0 text-[color:var(--v2-color-accent)]" />
          {t('Arrivé à {heure}', { heure: heure(etat.arrivee_at) })}
        </p>
      )}
      {avancement === 'termine' && etat.lavage_termine_at && (
        <p className={`flex items-center gap-1.5 text-[13.5px] ${corps}`}>
          <Check size={15} strokeWidth={2.4} aria-hidden className="shrink-0 text-[color:var(--v2-color-vert)]" />
          {t('Lavage terminé à {heure}', { heure: heure(etat.lavage_termine_at) })}
          {etat.duree_lavage_min !== null && (
            <span className={`${corpsFort} text-[color:var(--v2-color-gris)]`}> · {t('{duree} de prestation', { duree: formaterDuree(etat.duree_lavage_min) })}</span>
          )}
        </p>
      )}
      {employe && avancement === 'attendu' && (
        <button
          type="button" disabled={enCours} onClick={() => void signaler('arrive')}
          className={`${BOUTON} h-12 w-full gap-2`}
          style={{ ...PRESSION, background: 'var(--v2-color-accent)', color: 'var(--v2-color-sur-accent)' }}
        >
          <MapPin size={17} strokeWidth={2} aria-hidden />
          {t('Je suis arrivé')}
        </button>
      )}
      {employe && avancement === 'arrive' && (
        <button
          type="button" disabled={enCours} onClick={() => void signaler('termine')}
          className={`${BOUTON} h-12 w-full gap-2`}
          style={{ ...PRESSION, background: 'var(--v2-color-encre)', color: 'var(--v2-color-surface)' }}
        >
          <Check size={17} strokeWidth={2.4} aria-hidden />
          {t('Lavage terminé')}
        </button>
      )}
      {erreur && <p className="text-[12.5px] text-[color:var(--v2-color-rouge)]" role="alert">{erreur}</p>}
    </div>
  )
}
