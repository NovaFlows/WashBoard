import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const { after } = vi.hoisted(() => ({ after: vi.fn() }))
vi.mock('next/server', () => ({ after }))
import { apresReponse, lancer } from './apresReponse'

beforeEach(() => { after.mockReset(); vi.spyOn(console, 'error').mockImplementation(() => {}) })
afterEach(() => vi.restoreAllMocks())

describe('apresReponse', () => {
  it('confie la tâche à Next et rend la main sans l’exécuter', async () => {
    const tache = vi.fn(async () => {})
    await apresReponse('x', tache)
    expect(after).toHaveBeenCalledOnce()
    expect(tache).not.toHaveBeenCalled()
    await after.mock.calls[0][0]()
    expect(tache).toHaveBeenCalledOnce()
  })
  it('hors d’une requête, l’exécute tout de suite', async () => {
    after.mockImplementation(() => { throw new Error('outside a request scope') })
    const tache = vi.fn(async () => {})
    await apresReponse('x', tache)
    expect(tache).toHaveBeenCalledOnce()
  })
  it('une tâche en panne est tracée et ne remonte pas', async () => {
    await apresReponse('emails.failed', async () => { throw new Error('panne') })
    await expect(after.mock.calls[0][0]()).resolves.toBeUndefined()
    expect(String(vi.mocked(console.error).mock.calls[0][0])).toContain('emails.failed')
  })
})

describe('lancer', () => {
  it('démarre une lecture paresseuse sans attendre', async () => {
    const then = vi.fn((ok: (v: number) => unknown) => ok(3))
    const p = lancer({ then } as unknown as PromiseLike<number>)
    await Promise.resolve()
    expect(then).toHaveBeenCalledOnce()
    expect(await p).toBe(3)
  })
  it('rend l’échec à celui qui attend', async () => {
    await expect(lancer(Promise.reject(new Error('panne')))).rejects.toThrow('panne')
  })
})
