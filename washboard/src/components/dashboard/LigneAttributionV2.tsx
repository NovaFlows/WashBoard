'use client'

import { useEffect, useState } from 'react'
import { corpsFort } from '@/components/dashboard/FeuilleV2'
import ListeChoixV2, { type OptionChoix } from '@/components/dashboard/ListeChoixV2'
import { useT } from '@/components/i18n/I18nProvider'
import { useOffre } from '@/components/dashboard/OffreContext'

// « Attribué à » dans la fiche d'un rendez-vous (offre Business) : le manager choisit lequel de ses laveurs s'en
// charge. S'auto-masque pour tout compte sans multi-laveurs (l'API répond 403) ou sans employé : aucune donnée
// d'offre n'est passée par le calendrier. Le laveur attribué voit ce rendez-vous dans son agenda (/employe).
// Un laveur déjà pris sur ce créneau (autre rendez-vous qui chevauche) est grisé et non choisissable ; le serveur
// le refuse aussi (409).

type Membre = { id: string; name: string; active: boolean }

/** Émis après chaque attribution réussie : { id: rendez-vous, membreId: laveur ou null }. */
export const EVENEMENT_ATTRIBUTION = 'washboard:attribution'

const heureParis = (iso: string) =>
  new Date(iso).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** N'interroge rien tant que l'offre n'a pas le multi-laveurs : les autres comptes n'ont aucun appel de plus. */
export default function LigneAttributionV2({ rdvId }: { rdvId: string }) {
  const { offre } = useOffre()
  if (offre !== 'business') return null
  return <Corps rdvId={rdvId} />
}

function Corps({ rdvId }: { rdvId: string }) {
  const t = useT()
  const [membres, setMembres] = useState<Membre[] | null>(null)
  const [courant, setCourant] = useState<string>('')
  const [occupes, setOccupes] = useState<Record<string, string>>({})
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    let actif = true
    Promise.all([
      fetch('/api/equipe/membres').then(r => (r.ok ? r.json() : null)),
      fetch(`/api/bookings/${rdvId}/assignation`).then(r => (r.ok ? r.json() : null)),
    ])
      .then(([liste, attribution]) => {
        if (!actif || !liste || !attribution) return
        setMembres((liste.membres ?? []) as Membre[])
        setCourant(attribution.membreId ?? '')
        setOccupes((attribution.occupes ?? {}) as Record<string, string>)
      })
      .catch(() => { /* ligne facultative : en cas de panne, elle reste masquée */ })
    return () => { actif = false }
  }, [rdvId])

  const choix = (membres ?? []).filter(m => m.active || m.id === courant)
  if (choix.length === 0) return null

  async function changer(valeur: string) {
    setErreur(null)
    const avant = courant
    setCourant(valeur)
    const r = await fetch(`/api/bookings/${rdvId}/assignation`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ membreId: valeur || null }),
    })
    if (r.ok) {
      // L'agenda (filtre « Laveur ») met son rendez-vous à jour sans recharger la page.
      window.dispatchEvent(new CustomEvent(EVENEMENT_ATTRIBUTION, { detail: { id: rdvId, membreId: valeur || null } }))
    } else {
      setCourant(avant)
      const j = await r.json().catch(() => ({}))
      setErreur(typeof j.error === 'string' ? t(j.error) : t('Action impossible, réessayez.'))
    }
  }

  const options: OptionChoix[] = [
    { valeur: '', libelle: t('Non attribué') },
    ...choix.map(m => {
      const jusqua = occupes[m.id]
      // Le laveur déjà attribué à CE rendez-vous reste choisi même si un autre chevauche (cas d'une attribution ancienne).
      const occupe = !!jusqua && m.id !== courant
      return {
        valeur: m.id,
        libelle: m.name,
        desactive: occupe,
        detail: occupe ? t('Occupé jusqu’à {heure}', { heure: heureParis(jusqua) }) : undefined,
      }
    }),
  ]

  return (
    <div className="mt-3">
      <label className={`block text-[12.5px] ${corpsFort} text-[color:var(--v2-color-gris)]`} htmlFor={`attr-${rdvId}`}>{t('Attribué à')}</label>
      <div className="mt-1">
        <ListeChoixV2 id={`attr-${rdvId}`} options={options} valeur={courant} onChange={v => void changer(v)} libelleAccessible={t('Attribué à')} />
      </div>
      {erreur && <p className="mt-1 text-[12.5px] text-[color:var(--v2-color-rouge)]" role="alert">{erreur}</p>}
    </div>
  )
}
