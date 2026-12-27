'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { ongletDevisOuvert, retenirOnglet } from '@/lib/devisMemoire'
import { useT } from '@/components/i18n/I18nProvider'
import DemandeDevis, { type LaveurDevis } from './DemandeDevis'

const DemanderDevis = createContext<((objet: string | null) => void) | null>(null)
/** Ouvre l'onglet devis avec la catégorie déjà cochée. `null` : ce laveur ne propose pas de devis en ligne. */
export const useDemanderDevis = () => useContext(DemanderDevis)

/** « Réserver » / « Demander un devis » en haut de la page publique (lib/demandesDevis.ts). La réservation reste montée quand
 *  elle est cachée : passer d'un onglet à l'autre n'efface rien. */
export default function OngletsReservation({ laveur, objets, accent, dansLaPage = false, children }: {
  laveur: LaveurDevis
  objets: string[]
  accent: string
  /** Page personnalisée : onglets et choix à la couleur du laveur, et le bouton du devis reste dans la page (pas de barre fixe). */
  dansLaPage?: boolean
  children: React.ReactNode
}) {
  const t = useT()
  const [devis, setDevis] = useState(false)
  // Le formulaire de devis n'est monté qu'à la première ouverture : un visiteur qui réserve ne charge rien de plus.
  const [ouvert, setOuvert] = useState(false)
  const [voulu, setVoulu] = useState<{ objet: string | null } | null>(null)
  const demander = useCallback((objet: string | null) => {
    setVoulu({ objet })
    setOuvert(true)
    setDevis(true)
    retenirOnglet(laveur.id, true)
    window.scrollTo({ top: 0 })
  }, [laveur.id])
  const choisir = (d: boolean) => { setDevis(d); if (d) setOuvert(true) }
  // Page rechargée : on revient sur l'onglet où l'on était. Après le montage seulement, le serveur ne le connaît pas.
  // Une prestation demandée par l'adresse passe avant : elle est cochée dans « Réserver ».
  // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture du navigateur au montage
  useEffect(() => { if (!new URLSearchParams(window.location.search).has('prestation') && ongletDevisOuvert(laveur.id)) choisir(true) }, [laveur.id])
  return <>
    <div role="tablist" aria-label={t('Réserver ou demander un devis')} className="mb-3 grid grid-cols-2 gap-1 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-1">
      {[false, true].map(d => <button key={String(d)} type="button" role="tab" id={d ? 'onglet-devis' : 'onglet-reserver'} aria-selected={devis === d}
        aria-controls={d ? 'panneau-devis' : 'panneau-reserver'} onClick={() => { choisir(d); retenirOnglet(laveur.id, d) }}
        className={'min-h-11 rounded-xl text-sm font-semibold ' + (devis !== d ? 'text-zinc-500 dark:text-zinc-400' : dansLaPage ? 'text-white' : 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900')}
        style={dansLaPage && devis === d ? { backgroundColor: accent } : undefined}>
        {d ? t('Demander un devis') : t('Réserver')}
      </button>)}
    </div>
    <div id="panneau-reserver" role="tabpanel" aria-labelledby="onglet-reserver" hidden={devis}><DemanderDevis.Provider value={demander}>{children}</DemanderDevis.Provider></div>
    <div id="panneau-devis" role="tabpanel" aria-labelledby="onglet-devis" hidden={!devis} className={dansLaPage ? 'wb-devis-dans-la-page' : undefined}>
      {ouvert && <DemandeDevis laveur={laveur} objets={objets} accent={accent} voulu={voulu} />}
    </div>
  </>
}
