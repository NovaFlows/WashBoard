'use client'

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { ChevronRight } from 'lucide-react'
import { Feuille, corpsFort, PRESSION } from '@/components/dashboard/FeuilleV2'
import { applicationsItineraire, detecterPlateforme } from '@/lib/itineraire'
import { LogoApplication } from '@/components/dashboard/LogosItineraire'
import { useT } from '@/components/i18n/I18nProvider'

// « Ouvrir l'itinéraire avec… » — feuille du bas de l'accueil v2 (PWA). Demande
// d'Alexandre, 2026-09-24 : Plans, Waze ou Google Maps selon le téléphone, sans
// Plans sur Android (voir `@/lib/itineraire`, qui porte la règle et ses tests).
//
// Montée seulement après le toucher du bouton, donc côté navigateur : lire
// `navigator` directement ici ne crée aucun désaccord d'hydratation.
//
// Posée directement dans <body> : la carte du prochain rendez-vous est en verre sur téléphone, et un
// `backdrop-filter` devient le repère des éléments `position: fixed` qu'il contient. La feuille restait
// donc enfermée et rognée dans la carte, page bloquée (signalé par Alexandre, 2027-01-02).
//
// Chaque application est un simple lien : rien ne se lance sans un toucher de
// plus, et rien n'est mémorisé. Le lien ouvre l'application quand elle est
// installée (Plans, Waze, Google Maps) ; sinon la version web. Non vérifié sur
// un vrai téléphone : le geste d'ouverture d'application depuis une PWA
// installée dépend de l'appareil.
export default function ChoixItineraireV2({ adresse, onClose }: { adresse: string; onClose: () => void }) {
  const t = useT()
  const plateforme = detecterPlateforme(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)
  const applications = applicationsItineraire(adresse, plateforme)

  // Double toucher sur « Itinéraire » : le second tombait sur le fond (fenêtre refermée aussitôt) ou sur
  // une application. On ignore donc les touchers pendant que la feuille monte.
  const prete = useRef(false)
  useEffect(() => {
    const id = setTimeout(() => { prete.current = true }, 400)
    return () => clearTimeout(id)
  }, [])
  const fermer = () => { if (prete.current) onClose() }

  return createPortal(
    <Feuille titre={t('Ouvrir avec')} sousTitre={adresse} onClose={fermer}>
      <ul className="-mt-1 mb-2 divide-y divide-[color:var(--v2-filet)] rounded-[var(--v2-radius-carte)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)]">
        {applications.map(app => (
          <li key={app.id}>
            <a
              href={app.lien}
              target="_blank"
              rel="noopener noreferrer"
              onClick={e => { if (prete.current) onClose(); else e.preventDefault() }}
              className={`flex min-h-[60px] items-center gap-3.5 px-4 text-[16px] ${corpsFort} text-[color:var(--v2-color-encre)] transition-colors active:bg-[color:var(--v2-filet)]`}
              style={PRESSION}
            >
              <span className="h-[40px] w-[40px] shrink-0 overflow-hidden rounded-[9px]">
                <LogoApplication application={app.id} />
              </span>
              <span className="flex-1">{app.nom}</span>
              <ChevronRight size={18} strokeWidth={2} className="shrink-0 text-[color:var(--v2-color-gris)]" aria-hidden />
            </a>
          </li>
        ))}
      </ul>
    </Feuille>,
    document.body,
  )
}
