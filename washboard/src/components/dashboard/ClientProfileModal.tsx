'use client'

import { useDesignMobile } from '@/hooks/useDesignMobile'
import type { ClientProfile } from '@/lib/clientProfile'
import type { Doublon } from '@/lib/doublons'
import type { Etiquette } from '@/lib/etiquettesClient'
import ClientProfileModalV1 from '@/components/dashboard/ClientProfileModalV1'
import ClientProfileModalV2 from '@/components/dashboard/ClientProfileModalV2'

// Aiguillage v1/v2 de la fiche client : la V2 (feuille qui monte du bas, jetons v2, piège de
// focus, boutons Appeler/Message) s'affiche sur téléphone ; la V1 (carte centrée classique,
// reprise à l'identique du dernier commit avant le passage en v2, 8a1efa6) seulement quand
// l'appelant ne passe pas `v2` — aujourd'hui CrmDashboard.tsx (`/dashboard/crm`), sur
// ordinateur. Voir useDesignMobile.ts.
//
// Import unique pour tout le reste du dashboard : ClientsViewV2.tsx, CrmDashboard.tsx et
// ChiffresClients.tsx importent ClientProfileModal sans rien savoir de l'aiguillage.
//
// `v2` : permet à un appelant qui a DÉJÀ tranché pour toute la page (ClientsViewV2.tsx,
// ChiffresClients.tsx) de l'imposer ici plutôt que de le redemander avec le seul critère
// `useDesignMobile()`. Omis (CrmDashboard.tsx) : V2 sur téléphone, V1 sur ordinateur.
export default function ClientProfileModal({
  profile,
  onClose,
  entrepriseDuContact,
  entreprisesDisponibles,
  onOuvrirEntreprise,
  doublon,
  etiquettes,
  nomLaveur,
  v2,
  panneau,
}: {
  profile: ClientProfile
  onClose: () => void
  /** Fiche entreprise (2026-09-28) : V1 n'y a pas accès, ces props sont ignorées côté site. */
  entrepriseDuContact?: { id: string; nom: string; role: string | null } | null
  entreprisesDisponibles?: { id: string; nom: string }[]
  onOuvrirEntreprise?: (id: string) => void
  doublon?: Doublon | null
  /** Étiquettes automatiques du client (gros client, absent depuis X mois…) — v2 seulement. */
  etiquettes?: Etiquette[]
  nomLaveur?: string
  /** Impose la présentation v2 (voir plus haut) sans repasser par `usePwaStandalone()`. */
  v2?: boolean
  /** Panneau fixe à côté de la liste plutôt que feuille/carte qui se superpose — v2 bureau
   *  uniquement (voir ClientsViewV2.tsx, `ClientProfileModalV2.tsx`). Ignoré par V1 et par le
   *  cas PWA (qui reste une feuille/carte superposée, inchangé). */
  panneau?: boolean
}) {
  const isPwa = useDesignMobile()
  const estV2 = v2 ?? isPwa
  return estV2
    ? (
      <ClientProfileModalV2
        profile={profile} onClose={onClose}
        entrepriseDuContact={entrepriseDuContact} entreprisesDisponibles={entreprisesDisponibles}
        onOuvrirEntreprise={onOuvrirEntreprise} doublon={doublon} nomLaveur={nomLaveur}
        etiquettes={etiquettes} panneau={panneau}
      />
    )
    : <ClientProfileModalV1 profile={profile} onClose={onClose} />
}
