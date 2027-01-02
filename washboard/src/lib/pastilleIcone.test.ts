import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CACHE_PASTILLE, CLE_PASTILLE, EVENEMENT_NOTIFICATION, pastilleIconeOuverte, reglerPastilleIcone } from './pastilleIcone'
import { messageRappel } from './rappelTerminer'
import { SLUG_DEMO } from './slugDemo'

type Ecouteur = (e: Record<string, unknown>) => void

/** Un cache en mémoire, partagé par la page et le vrai public/sw.js. */
function fauxStockage() {
  const caches = new Map<string, Map<string, string>>()
  return {
    keys: async () => [...caches.keys()],
    delete: async (n: string) => caches.delete(n),
    open: async (nom: string) => {
      if (!caches.has(nom)) caches.set(nom, new Map())
      const c = caches.get(nom)!
      return {
        addAll: async () => {},
        match: async (k: string) => (c.has(k) ? new Response(c.get(k)) : undefined),
        put: async (k: string, r: Response) => { c.set(k, await r.text()) },
      }
    },
  }
}

let stockage: ReturnType<typeof fauxStockage>
type Poser = (n?: number) => Promise<void>
let nav: { setAppBadge: ReturnType<typeof vi.fn<Poser>>; clearAppBadge: ReturnType<typeof vi.fn<() => Promise<void>>> }
let fenetres: { focused: boolean; url: string; postMessage: ReturnType<typeof vi.fn> }[]
let ecouteurs: Record<string, Ecouteur>
let affichees: string[]
let reponseApi: { ok: boolean; status: number }

const regler = (n: number) => reglerPastilleIcone(n, nav, stockage as unknown as CacheStorage)
async function declencher(type: string, evenement: Record<string, unknown>) {
  const attentes: Promise<unknown>[] = []
  ecouteurs[type]({ ...evenement, waitUntil: (p: Promise<unknown>) => attentes.push(p) })
  await Promise.all(attentes)
}
const recevoir = (donnees: object) => declencher('push', { data: { json: () => donnees } })

beforeEach(() => {
  stockage = fauxStockage(); fenetres = []; ecouteurs = {}; affichees = []; reponseApi = { ok: true, status: 200 }
  nav = { setAppBadge: vi.fn<Poser>(async () => {}), clearAppBadge: vi.fn(async () => {}) }
  const self = {
    navigator: nav, location: { origin: 'https://www.washboard.fr' }, skipWaiting: async () => {},
    clients: { matchAll: async () => fenetres, claim: async () => {} },
    registration: { showNotification: async (titre: string) => { affichees.push(titre) } },
    addEventListener: (t: string, f: Ecouteur) => { ecouteurs[t] = f },
  }
  vm.runInNewContext(readFileSync('public/sw.js', 'utf8'), { self, caches: stockage, Response, URL, fetch: async () => reponseApi })
})

describe('chiffre rouge sur l’icône', () => {
  it('ouvert à tous les laveurs, jamais sur la démo ni sans compte', () => {
    expect(pastilleIconeOuverte('autonettoyage')).toBe(true)
    expect(pastilleIconeOuverte('un-autre')).toBe(true)
    expect(pastilleIconeOuverte(SLUG_DEMO)).toBe(false)
    expect(pastilleIconeOuverte(null)).toBe(false)
  })

  it('pose, efface, et ne lève jamais', async () => {
    await regler(3); expect(nav.setAppBadge).toHaveBeenLastCalledWith(3)
    await regler(0); expect(nav.clearAppBadge).toHaveBeenCalledOnce()
    await expect(reglerPastilleIcone(2, {}, undefined)).resolves.toBeUndefined()
    await expect(reglerPastilleIcone(2, { setAppBadge: async () => { throw new Error('refusé') } }, undefined)).resolves.toBeUndefined()
  })

  it('chaque notification ajoute 1 à ce qui attendait déjà, même deux à la fois', async () => {
    await regler(2)
    await Promise.all([recevoir({ title: 'Nouveau rendez-vous' }), recevoir({ title: 'Message du support' })])
    expect(nav.setAppBadge).toHaveBeenLastCalledWith(4)
    expect(affichees).toHaveLength(2)
  })

  it('le rappel de 22 h s’affiche sans compter', async () => {
    await regler(1); nav.setAppBadge.mockClear()
    await recevoir(messageRappel(2, '2026-12-24'))
    expect(affichees).toHaveLength(1)
    expect(nav.setAppBadge).not.toHaveBeenCalled()
  })

  it('rien sur un appareil où l’application ne l’a jamais posé', async () => {
    await recevoir({ title: 'Nouveau rendez-vous' })
    expect(affichees).toHaveLength(1)
    expect(nav.setAppBadge).not.toHaveBeenCalled()
  })

  it('application sous les yeux : prévenue, sans chiffre en plus', async () => {
    await regler(0)
    fenetres = [{ focused: true, url: 'https://www.washboard.fr/dashboard', postMessage: vi.fn() }]
    await recevoir({ title: 'Nouvelle demande de devis' })
    expect(fenetres[0].postMessage).toHaveBeenCalledWith({ type: EVENEMENT_NOTIFICATION })
    expect(nav.setAppBadge).not.toHaveBeenCalled()
  })

  it('répondre depuis la notification retire 1 ; un échec ne retire rien', async () => {
    await regler(2)
    const clic = { action: 'confirmer', notification: { close: () => {}, data: { bookingId: 'r1' } } }
    reponseApi = { ok: false, status: 401 }
    await declencher('notificationclick', clic)
    expect(nav.setAppBadge).toHaveBeenLastCalledWith(2)
    reponseApi = { ok: true, status: 200 }
    await declencher('notificationclick', clic)
    expect(nav.setAppBadge).toHaveBeenLastCalledWith(1)
  })

  it('une mise à jour du service worker garde le compte', async () => {
    await regler(5)
    await stockage.open('washboard-v1')
    await declencher('activate', {})
    expect(await stockage.keys()).toEqual([CACHE_PASTILLE])
    expect(await (await (await stockage.open(CACHE_PASTILLE)).match(CLE_PASTILLE))?.text()).toBe('5')
  })
})
