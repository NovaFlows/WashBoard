// Ce que la page publique retient d'une demande de devis, le temps de l'onglet du navigateur (sessionStorage) :
// recharger la page doit remontrer « Demande envoyée », pas ramener à la réservation (Alexandre, 2026-12-24).

export type DemandeEnvoyee = { resume: string; adresse: string; email: string; le: string }

const cleOnglet = (washerId: string) => `wb-devis-onglet-${washerId}`
const cleDemande = (washerId: string) => `wb-devis-envoyee-${washerId}`

// Navigation privée ou stockage plein : la page marche, elle oublie seulement au rechargement.
function lire(cle: string): string | null {
  try { return window.sessionStorage.getItem(cle) } catch { return null }
}
function ecrire(cle: string, valeur: string | null): void {
  try {
    if (valeur === null) window.sessionStorage.removeItem(cle)
    else window.sessionStorage.setItem(cle, valeur)
  } catch { /* rien à faire */ }
}

export const ongletDevisOuvert = (washerId: string): boolean => lire(cleOnglet(washerId)) === '1'
export const retenirOnglet = (washerId: string, devis: boolean): void => ecrire(cleOnglet(washerId), devis ? '1' : null)

export function demandeEnvoyee(washerId: string): DemandeEnvoyee | null {
  const brut = lire(cleDemande(washerId))
  if (!brut) return null
  try {
    const d = JSON.parse(brut) as Partial<DemandeEnvoyee> | null
    const textes = [d?.resume, d?.adresse, d?.email, d?.le]
    return textes.every(v => typeof v === 'string') && !Number.isNaN(Date.parse(d!.le!)) ? d as DemandeEnvoyee : null
  } catch { return null }
}
export const retenirDemande = (washerId: string, d: DemandeEnvoyee | null): void => ecrire(cleDemande(washerId), d && JSON.stringify(d))
