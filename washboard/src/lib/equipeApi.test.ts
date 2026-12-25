import { describe, it, expect, vi, beforeEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const etat = vi.hoisted(() => ({ user: null as { id: string; email?: string } | null, warn: vi.fn() }))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: etat.user } }) } }),
}))
vi.mock('@/lib/logger', () => ({ logger: { warn: etat.warn, info: vi.fn(), error: vi.fn() } }))

import { exigerEquipeApi } from './equipeApi'

beforeEach(() => {
  etat.user = null
  etat.warn.mockClear()
  process.env.SUPPORT_ADMIN_USER_IDS = 'membre-1, MEMBRE-2'
})

describe('exigerEquipeApi', () => {
  it('sans session : 401 « Non autorisé », rien dans les journaux', async () => {
    const garde = await exigerEquipeApi('support.test.denied')
    expect(garde.ok).toBe(false)
    if (garde.ok) return
    expect(garde.reponse.status).toBe(401)
    expect(await garde.reponse.json()).toEqual({ error: 'Non autorisé' })
    expect(etat.warn).not.toHaveBeenCalled()
  })

  it('connecté mais hors équipe : même 401 au même corps, refus journalisé avec l\'identifiant', async () => {
    etat.user = { id: 'laveur-9' }
    const garde = await exigerEquipeApi('support.test.denied')
    expect(garde.ok).toBe(false)
    if (garde.ok) return
    expect(garde.reponse.status).toBe(401)
    expect(await garde.reponse.json()).toEqual({ error: 'Non autorisé' })
    expect(etat.warn).toHaveBeenCalledTimes(1)
    expect(etat.warn).toHaveBeenCalledWith('support.test.denied', { userId: 'laveur-9' })
  })

  it('liste des membres absente : personne n\'est de l\'équipe', async () => {
    delete process.env.SUPPORT_ADMIN_USER_IDS
    etat.user = { id: 'membre-1' }
    const garde = await exigerEquipeApi('support.test.denied')
    expect(garde.ok).toBe(false)
    expect(etat.warn).toHaveBeenCalledTimes(1)
  })

  it('membre de l\'équipe (identifiant insensible à la casse) : passe, avec l\'utilisateur', async () => {
    etat.user = { id: 'membre-2', email: 'a@b.fr' }
    const garde = await exigerEquipeApi('support.test.denied')
    expect(garde.ok).toBe(true)
    if (!garde.ok) return
    expect(garde.user.id).toBe('membre-2')
    expect(etat.warn).not.toHaveBeenCalled()
  })
})

// Garde-fou : une route de `api/support` ajoutée ou modifiée ne peut pas oublier la garde.
describe('routes api/support réservées à l\'équipe', () => {
  const racine = path.join(process.cwd(), 'src/app/api/support')
  const routes = (fs.readdirSync(racine, { recursive: true }) as string[])
    .map(f => f.replace(/\\/g, '/'))
    .filter(f => f.endsWith('route.ts'))
    .sort()

  // Côté laveur : ouvertes à tout laveur connecté, filtrées par leur propre fiche.
  const COTE_LAVEUR = ['grant/route.ts', 'non-lues/route.ts', 'questions/route.ts', 'questions/[id]/route.ts']
  // Répond `{ membre: false }` au lieu de refuser : un 401 casserait `useEstEquipeSupport`.
  const SANS_REFUS = ['est-equipe/route.ts']
  /** Ouverte au laveur du fil ET à l'équipe : garde propre, testée dans son `route.test.ts`. */
  const LES_DEUX = ['photos/[message]/[index]/route.ts']
  // Handlers qui passent par une fonction locale, elle-même construite sur la garde.
  const GARDE_LOCALE: Record<string, string> = { 'team-questions/[id]/route.ts': 'equipeConnectee(' }

  it('chaque route est classée : côté laveur, sans refus, ou gardée', () => {
    expect(routes.length).toBeGreaterThan(20)
    for (const f of routes) {
      if ([...COTE_LAVEUR, ...SANS_REFUS, ...LES_DEUX].includes(f)) continue
      const source = fs.readFileSync(path.join(racine, f), 'utf8')
      expect(source, f).toContain('exigerEquipeApi(')
      expect(source, `${f} : la garde ne doit pas être refaite à la main`).not.toContain('isSupportMember(')
    }
  })

  it('chaque handler appelle la garde avant de lire le corps ou d\'ouvrir le client admin', () => {
    for (const f of routes) {
      if ([...COTE_LAVEUR, ...SANS_REFUS, ...LES_DEUX].includes(f)) continue
      const source = fs.readFileSync(path.join(racine, f), 'utf8')
      const garde = GARDE_LOCALE[f] ?? 'exigerEquipeApi('
      const departs = [...source.matchAll(/export async function (GET|POST|PUT|PATCH|DELETE)\(/g)]
      expect(departs.length, f).toBeGreaterThan(0)
      departs.forEach((d, i) => {
        const corps = source.slice(d.index, departs[i + 1]?.index)
        const posGarde = corps.indexOf(garde)
        expect(posGarde, `${f} ${d[1]} : garde absente`).toBeGreaterThan(-1)
        for (const avant of ['request.json', 'createAdminClient(']) {
          const pos = corps.indexOf(avant)
          if (pos !== -1) expect(posGarde, `${f} ${d[1]} : ${avant} avant la garde`).toBeLessThan(pos)
        }
      })
      if (GARDE_LOCALE[f]) {
        const local = source.slice(source.indexOf('async function equipeConnectee'))
        expect(local.slice(0, local.indexOf('\n}\n'))).toContain('exigerEquipeApi(')
      }
    }
  })
})
