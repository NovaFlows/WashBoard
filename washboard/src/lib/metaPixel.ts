// Chargement du Pixel Meta et envoi de ses événements.
//
// Tout ici part du même principe : RIEN ne se charge tant que personne n'a
// accepté. Le script de Facebook n'est pas seulement inactif avant le clic —
// il n'est pas présent dans la page. C'est la seule façon de garantir qu'aucun
// cookie tiers n'est déposé, puisqu'un script chargé en dépose à l'instant où
// il s'exécute, bien avant qu'on lui demande quoi que ce soit.
//
// L'état vit dans le module plutôt que dans un contexte React : le formulaire
// de réservation peut alors signaler un événement sans savoir si le Pixel
// existe, et sans qu'on ait à faire descendre une information de consentement
// à travers cinq composants. Quand rien n'est chargé, l'appel ne fait rien.

declare global {
  interface Window {
    fbq?: ((...args: unknown[]) => void) & { queue?: unknown[]; loaded?: boolean; version?: string; callMethod?: unknown }
    _fbq?: unknown
  }
}

const ID_SCRIPT = 'wb-meta-pixel'

/** L'identifiant réellement chargé, ou `null`. Sert de garde-fou : deux appels
 *  n'initialisent jamais deux fois le même Pixel, ce qui doublerait chaque
 *  événement et donc chaque conversion remontée à Meta. */
let pixelActif: string | null = null

/** Le visiteur a accepté que son email et son téléphone partent, brouillés, par le serveur (API Conversions). */
let coordonneesAcceptees = false

export function accepterCoordonnees(oui: boolean): void {
  coordonneesAcceptees = oui
}

/** Ce que la réservation transmet au serveur pour l'API Conversions, ou `undefined` sans accord. Le numéro tiré ici est
 *  aussi donné au pixel : Meta reçoit deux fois la même réservation et n'en compte qu'une. */
export function accordPourServeur(): { evenement: string; fbp?: string; fbc?: string } | undefined {
  if (typeof window === 'undefined' || !pixelActif || !coordonneesAcceptees) return undefined
  try {
    const cookie = (nom: string) => document.cookie.split('; ').find(c => c.startsWith(nom + '='))?.slice(nom.length + 1)
    // Avec un bloqueur, le cookie `_fbc` n'existe pas : le clic sur la publicité se lit encore dans l'adresse.
    const clic = new URLSearchParams(window.location.search).get('fbclid')
    const fbp = cookie('_fbp')
    const fbc = cookie('_fbc') ?? (clic ? `fb.1.${Date.now()}.${clic}` : undefined)
    return { evenement: crypto.randomUUID(), ...(fbp ? { fbp } : {}), ...(fbc ? { fbc } : {}) }
  } catch {
    return undefined
  }
}

export function pixelCharge(): boolean {
  return pixelActif !== null
}

/** Injecte le script de Meta et déclenche la première vue.
 *
 *  À n'appeler QU'APRÈS un consentement explicite. La fonction ne vérifie pas
 *  le consentement elle-même : ce n'est pas son rôle, et un garde-fou dupliqué
 *  à deux endroits finit toujours par diverger. C'est `peutChargerPixel`
 *  (consentement.ts) qui décide, et cette fonction qui exécute. */
export function chargerPixel(pixelId: string): void {
  if (typeof window === 'undefined' || !pixelId) return
  if (pixelActif === pixelId) return

  // Le fragment officiel de Meta, écrit à la main pour rester lisible : il
  // crée une file d'attente pour que les événements envoyés avant l'arrivée du
  // script ne soient pas perdus.
  if (!window.fbq) {
    const f = function (...args: unknown[]) {
      const q = f as unknown as { callMethod?: (...a: unknown[]) => void; queue: unknown[] }
      if (q.callMethod) q.callMethod(...args)
      else q.queue.push(args)
    } as Window['fbq'] & { queue: unknown[] }
    f.queue = []
    f.loaded = true
    f.version = '2.0'
    window.fbq = f
    window._fbq = f
  }

  if (!document.getElementById(ID_SCRIPT)) {
    const script = document.createElement('script')
    script.id = ID_SCRIPT
    script.async = true
    script.src = 'https://connect.facebook.net/en_US/fbevents.js'
    document.head.appendChild(script)
  }

  // Sans ceci, le script de Meta envoie de lui-même chaque bouton touché (« Berline », « 14 h »…) : seuls partent les
  // événements choisis ci-dessous, ceux que décrit la politique de confidentialité.
  window.fbq?.('set', 'autoConfig', false, pixelId)
  window.fbq?.('init', pixelId)
  window.fbq?.('track', 'PageView')
  pixelActif = pixelId
}

/** Retire le Pixel de la page.
 *
 *  Appelé quand le visiteur revient sur son accord depuis « Gérer mes
 *  cookies ». Le script ne peut pas être « déchargé » au sens strict — il est
 *  déjà exécuté — mais on cesse immédiatement d'émettre, on retire la balise,
 *  et le rechargement de la page repart d'une feuille blanche. Sans cela, un
 *  visiteur qui retire son accord continuerait d'alimenter Meta jusqu'à ce
 *  qu'il ferme l'onglet. */
export function retirerPixel(): void {
  if (typeof window === 'undefined') return
  pixelActif = null
  coordonneesAcceptees = false
  document.getElementById(ID_SCRIPT)?.remove()
  // On neutralise la fonction plutôt que de la supprimer : du code déjà en vol
  // peut encore l'appeler, et la supprimer lèverait une exception dans la page
  // du laveur.
  if (window.fbq) window.fbq = (() => {}) as Window['fbq']
}

/** Les seuls événements qu'on envoie. Chacun correspond à un moment réel du
 *  parcours, sinon il pollue l'optimisation publicitaire du laveur au lieu de
 *  l'aider :
 *    PageView          la page s'ouvre ;
 *    InitiateCheckout  la réservation est commencée ;
 *    Lead              les coordonnées sont remplies et validées (jamais transmises) ;
 *    Schedule          le rendez-vous est pris ;
 *    Purchase          le même instant, avec le montant retenu par le serveur. */
export type EvenementPixel = 'PageView' | 'InitiateCheckout' | 'Lead' | 'Schedule' | 'Purchase'

/** Signale un événement, s'il y a un Pixel chargé. Sinon ne fait rien.
 *
 *  C'est ce silence qui permet au formulaire de réservation d'appeler cette
 *  fonction sans condition : le cas « pas de Pixel » et le cas « refusé » se
 *  traitent tout seuls, au même endroit, et un composant ne peut pas oublier
 *  de vérifier. */
export function evenementPixel(nom: EvenementPixel, params?: Record<string, unknown>, numero?: string): void {
  if (typeof window === 'undefined' || !pixelActif) return
  try {
    if (numero) window.fbq?.('track', nom, params ?? {}, { eventID: numero })
    else window.fbq?.('track', nom, params)
  } catch {
    // La mesure ne doit jamais casser une réservation. Un bloqueur de
    // publicité, une extension, un réseau coupé : rien de tout cela ne
    // regarde le client qui essaie de réserver son lavage.
  }
}
