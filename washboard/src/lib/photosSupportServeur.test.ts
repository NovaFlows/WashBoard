import { describe, it, expect, vi, beforeEach } from 'vitest'
import sharp from 'sharp'
import { NextRequest } from 'next/server'

const upload = vi.fn(), remove = vi.fn(), createSignedUrl = vi.fn(), list = vi.fn(), requete = vi.fn()
const from = vi.fn(() => ({ upload, remove, createSignedUrl, list }))
const maj: unknown[] = []
const table = () => {
  const b: Record<string, unknown> = {}
  Object.assign(b, { select: () => b, neq: () => b, lt: () => b, limit: () => requete(), update: (v: unknown) => { maj.push(v); return b }, in: async () => ({ error: null }) })
  return b
}
const admin = { storage: { from }, from: table } as never
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => admin }))
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn() } }))
const { deposerPhotos, lienPhoto, lireMessageSupport, purgerPhotosAnciennes, purgerPhotosDuLaveur } = await import('./photosSupportServeur')

const image = (format: 'png' | 'jpeg', l = 40, h = 30) => sharp({ create: { width: l, height: h, channels: 3, background: '#c33' } })[format]()
const fichier = (b: Buffer | string, nom = 'a.png', type = 'image/png') => new File([typeof b === 'string' ? b : new Uint8Array(b)], nom, { type })

beforeEach(() => {
  maj.length = 0
  from.mockClear()
  for (const f of [upload, remove, createSignedUrl, list, requete]) f.mockReset()
  upload.mockResolvedValue({ error: null }); remove.mockResolvedValue({ error: null })
  createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://prive/x' }, error: null })
})

describe('deposerPhotos', () => {
  it('range dans le dossier du laveur, réencodé en WebP et sans position GPS', async () => {
    const avecGps = await image('jpeg', 3000, 100).withExif({ IFD3: { GPSLatitude: '48/1 51/1 0/1', GPSLatitudeRef: 'N' } }).toBuffer()
    const r = await deposerPhotos('w1', [fichier(avecGps, 'a.jpg', 'image/jpeg')])
    expect(r.ok).toBe(true)
    const [chemin, octets] = upload.mock.calls[0]
    expect(chemin).toMatch(/^w1\/[0-9a-f-]{36}\/1\.webp$/)
    const meta = await sharp(octets).metadata()
    expect(meta.format).toBe('webp')
    expect(meta.width).toBe(2400)
    expect(meta.exif).toBeUndefined()
  })

  it.each([
    ['une page web renommée', '<html><script>alert(1)</script></html>'],
    ['un SVG', '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'],
    ['un faux PNG', '\x89PNG\r\n\x1a\n pas une image du tout'],
  ])('refuse %s, rien n’est écrit', async (_n, contenu) => {
    expect(await deposerPhotos('w1', [fichier(contenu)])).toMatchObject({ ok: false, statut: 400 })
    expect(upload).not.toHaveBeenCalled()
  })

  it('refuse cinq photos, ou une photo trop lourde', async () => {
    const f = fichier(await image('png').toBuffer())
    expect(await deposerPhotos('w1', [f, f, f, f, f])).toMatchObject({ ok: false, statut: 400 })
    expect(await deposerPhotos('w1', [fichier('x'.repeat(1_000_001))])).toMatchObject({ ok: false, statut: 413 })
    expect(upload).not.toHaveBeenCalled()
  })

  it('un envoi raté retire les photos déjà passées', async () => {
    upload.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { message: 'panne' } })
    const f = fichier(await image('png').toBuffer())
    expect(await deposerPhotos('w1', [f, f])).toMatchObject({ ok: false, statut: 503 })
    expect(remove.mock.calls[0][0]).toHaveLength(2)
  })

  it('sans photo : aucun accès au stockage', async () => {
    expect(await deposerPhotos('w1', [])).toEqual({ ok: true, chemins: [] })
    expect(from).not.toHaveBeenCalled()
  })
})

describe('lienPhoto', () => {
  it.each(['w2/a/1.webp', 'w1/../w2/a/1.webp', 'w10/a/1.webp', '', undefined])('ne signe jamais « %s » pour w1', async chemin => {
    expect(await lienPhoto(admin, 'w1', chemin)).toBeNull()
    expect(createSignedUrl).not.toHaveBeenCalled()
  })
  it('signe une photo du dossier, pour une minute', async () => {
    expect(await lienPhoto(admin, 'w1', 'w1/a/1.webp')).toBe('https://prive/x')
    expect(createSignedUrl).toHaveBeenCalledWith('w1/a/1.webp', 60)
  })
})

describe('lireMessageSupport', () => {
  const requeteFormulaire = (f: FormData) => new NextRequest('https://x.test', { method: 'POST', body: f })
  it('texte seul en JSON, comme avant', async () => {
    const r = await lireMessageSupport(new NextRequest('https://x.test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: ' bonjour ', questionId: 'q' }) }))
    expect(r).toEqual({ text: 'bonjour', questionId: 'q', photos: [] })
  })
  it('photo sans texte : un texte de remplacement ; rien du tout : vide', async () => {
    const f = new FormData(); f.append('photos', fichier('x'))
    expect((await lireMessageSupport(requeteFormulaire(f))).text).toBe('Capture d’écran')
    const vide = new FormData(); vide.append('text', '  ')
    expect((await lireMessageSupport(requeteFormulaire(vide))).text).toBe('')
  })
})

describe('effacement', () => {
  it('photos de plus de six mois : effacées, le message reste ; jamais hors du dossier du laveur', async () => {
    requete.mockResolvedValueOnce({ data: [{ id: 'm1', photos: ['w1/a/1.webp', 'w2/b/1.webp'], support_questions: { washer_id: 'w1' } }], error: null }).mockResolvedValueOnce({ data: [], error: null })
    await purgerPhotosAnciennes(admin)
    expect(remove).toHaveBeenCalledWith(['w1/a/1.webp'])
    expect(maj).toEqual([{ photos: [] }])
  })
  it('une colonne remplie à la main ne bloque pas l’effacement', async () => {
    const photos = Array.from({ length: 5000 }, (_, i) => `w1/${i}/1.webp`)
    requete.mockResolvedValueOnce({ data: [{ id: 'm1', photos, support_questions: { washer_id: 'w1' } }], error: null }).mockResolvedValueOnce({ data: [], error: null })
    await purgerPhotosAnciennes(admin)
    expect(remove.mock.calls[0][0]).toHaveLength(4)
    expect(maj).toEqual([{ photos: [] }])
  })
  it('compte supprimé : tout son dossier, et `false` si le stockage refuse', async () => {
    list.mockResolvedValue({ data: [{ name: 'a' }], error: null })
    expect(await purgerPhotosDuLaveur(admin, 'w1')).toBe(true)
    expect(remove.mock.calls[0][0]).toContain('w1/a/4.webp')
    remove.mockResolvedValue({ error: { message: 'panne' } })
    expect(await purgerPhotosDuLaveur(admin, 'w1')).toBe(false)
  })
})
