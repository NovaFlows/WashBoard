'use client'

import { useCallback, useEffect, useState } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import { corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import ListeChoixV2, { type OptionChoix } from '@/components/dashboard/ListeChoixV2'
import { useT } from '@/components/i18n/I18nProvider'
import { useOffre } from '@/components/dashboard/OffreContext'

// « Attribué à » dans la fiche d'un rendez-vous (offre Business) : le manager choisit lequel de ses laveurs s'en
// charge. S'auto-masque pour tout compte sans multi-laveurs (l'API répond 403) ou sans employé : aucune donnée
// d'offre n'est passée par le calendrier. Le laveur attribué voit ce rendez-vous dans son agenda (/employe).
// Un laveur déjà pris sur ce créneau (autre rendez-vous qui chevauche) est grisé et non choisissable ; le serveur
// le refuse aussi (409).

type Membre = { id: string; name: string; active: boolean }
/** Un autre rendez-vous du même jour, confié à un autre laveur : on peut échanger les deux laveurs. */
type Echange = { id: string; membreId: string; client: string; heure: string; simultane: boolean }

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
  const [echanges, setEchanges] = useState<Echange[]>([])
  const [echangeEnCours, setEchangeEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const lireAttribution = useCallback(async () => {
    const r = await fetch(`/api/bookings/${rdvId}/assignation`)
    return r.ok ? await r.json() : null
  }, [rdvId])

  useEffect(() => {
    let actif = true
    Promise.all([
      fetch('/api/equipe/membres').then(r => (r.ok ? r.json() : null)),
      lireAttribution(),
    ])
      .then(([liste, attribution]) => {
        if (!actif || !liste || !attribution) return
        setMembres((liste.membres ?? []) as Membre[])
        setCourant(attribution.membreId ?? '')
        setOccupes((attribution.occupes ?? {}) as Record<string, string>)
        setEchanges((attribution.echanges ?? []) as Echange[])
      })
      .catch(() => { /* ligne facultative : en cas de panne, elle reste masquée */ })
    return () => { actif = false }
  }, [lireAttribution])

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
      // Les échanges possibles dépendent du laveur choisi : on les relit.
      void lireAttribution().then(a => { if (a) { setEchanges((a.echanges ?? []) as Echange[]); setOccupes((a.occupes ?? {}) as Record<string, string>) } }).catch(() => {})
    } else {
      setCourant(avant)
      const j = await r.json().catch(() => ({}))
      setErreur(typeof j.error === 'string' ? t(j.error) : t('Action impossible, réessayez.'))
    }
  }

  async function intervertir(autre: Echange) {
    if (echangeEnCours) return
    setErreur(null); setEchangeEnCours(true)
    const moi = courant
    try {
      const r = await fetch(`/api/bookings/${rdvId}/intervertir`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ avecId: autre.id }),
      })
      if (!r.ok) {
        const j = await r.json().catch(() => ({}))
        setErreur(typeof j.error === 'string' ? t(j.error) : t('Action impossible, réessayez.'))
        return
      }
      // Les deux rendez-vous ont changé de mains : l'agenda met les deux à jour sans recharger la page.
      setCourant(autre.membreId)
      window.dispatchEvent(new CustomEvent(EVENEMENT_ATTRIBUTION, { detail: { id: rdvId, membreId: autre.membreId } }))
      window.dispatchEvent(new CustomEvent(EVENEMENT_ATTRIBUTION, { detail: { id: autre.id, membreId: moi } }))
      const a = await lireAttribution()
      if (a) { setEchanges((a.echanges ?? []) as Echange[]); setOccupes((a.occupes ?? {}) as Record<string, string>) }
    } catch {
      setErreur(t('Action impossible, réessayez.'))
    } finally { setEchangeEnCours(false) }
  }

  const nomDe = (id: string) => (membres ?? []).find(m => m.id === id)?.name ?? ''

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
      {courant && echanges.length > 0 && (
        <div className="mt-3">
          <p className={`text-[12.5px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>{t('Intervertir avec')}</p>
          <ul className="mt-1 space-y-1.5">
            {echanges.map(e => (
              <li key={e.id}>
                <button
                  type="button"
                  disabled={echangeEnCours}
                  onClick={() => void intervertir(e)}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] px-3 py-2 text-left transition-transform active:scale-[.98] disabled:opacity-50 motion-reduce:transition-none"
                >
                  <ArrowLeftRight size={16} strokeWidth={2} aria-hidden className="shrink-0 text-[color:var(--v2-color-accent)]" />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[13.5px] ${corpsFort}`}>{nomDe(e.membreId)}</span>
                    <span className={`block truncate text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
                      {heureParis(e.heure)} · {e.client}{e.simultane ? ` · ${t('En même temps')}` : ''}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {erreur && <p className="mt-1 text-[12.5px] text-[color:var(--v2-color-rouge)]" role="alert">{erreur}</p>}
    </div>
  )
}
