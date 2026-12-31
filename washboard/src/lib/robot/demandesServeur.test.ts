import { beforeEach, describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { fauxAdmin } from '@/lib/ia/fauxAdmin.test-aide'
import { enregistrerDemandeRobot, purgerPhotosRobot, rangerPhotosRobot } from './demandesServeur'

const CONV = '11111111-1111-4111-8111-111111111111', AUTRE = '22222222-2222-4222-8222-222222222222'
let tables: Record<string, Record<string, unknown>[]>, fichiers: string[]
const DEMANDE = { objet: 'Canapé', besoin: '3 places', nom: 'Julie', adresse: '' }, ESSAI = { telephone: '', essai: true }
const photo = async () => new Uint8Array(await sharp({ create: { width: 20, height: 20, channels: 3, background: 'red' } }).withExif({ IFD0: { Copyright: 'SECRET-GPS' } }).jpeg().toBuffer())
const contenus: Buffer[] = []
/** Un vrai petit stockage : des chemins, listés dossier par dossier. */
const stockage = {
  list: async (dossier: string, o: { limit: number; offset?: number }) => {
    const suites = fichiers.filter(f => f.startsWith(`${dossier}/`)).map(f => f.slice(dossier.length + 1))
    const noms = [...new Set(suites.map(s => s.split('/')[0]))].sort().slice(o.offset ?? 0, (o.offset ?? 0) + o.limit)
    return { data: noms.map(name => ({ name, id: suites.includes(name) ? 'f' : null })), error: null }
  },
  upload: async (chemin: string, image: Buffer) => { fichiers.push(chemin); contenus.push(image); return { error: null } },
  remove: async (chemins: string[]) => { fichiers = fichiers.filter(f => !chemins.includes(f)); return { error: null } },
}
const admin = () => ({ ...fauxAdmin(tables), storage: { from: () => stockage } })
beforeEach(() => { tables = { demandes_devis: [], robot_reglages: [{ washer_id: 'w1' }] }; fichiers = []; contenus.length = 0 })

describe('demandes du robot', () => {
  it('garde les photos arrivées avant la demande, sans leurs données cachées', async () => {
    expect(await rangerPhotosRobot(admin(), 'w1', CONV, [await photo(), await photo()])).toEqual({ ok: true, demandeId: null })
    expect(contenus[0].includes('SECRET-GPS')).toBe(false)
    const d = await enregistrerDemandeRobot(admin(), 'w1', CONV, DEMANDE, ESSAI)
    expect(d).toMatchObject({ nouvelle: true, photos: 2 })
    expect(tables.demandes_devis[0]).toMatchObject({ washer_id: 'w1', source: 'Essai du robot', reference_externe: `robot:${CONV}`, photos: fichiers })
  })
  it('un détail ou une photo de plus complètent la même demande', async () => {
    await enregistrerDemandeRobot(admin(), 'w1', CONV, DEMANDE, ESSAI)
    expect(await enregistrerDemandeRobot(admin(), 'w1', CONV, { ...DEMANDE, besoin: '3 places, taches' }, ESSAI)).toMatchObject({ nouvelle: false })
    expect(await rangerPhotosRobot(admin(), 'w1', CONV, [await photo()])).toMatchObject({ demandeId: tables.demandes_devis[0].id })
    expect(tables.demandes_devis).toHaveLength(1)
    expect(tables.demandes_devis[0]).toMatchObject({ besoin: '3 places, taches', photos: fichiers })
  })
  it('après la réponse du laveur, un autre besoin ouvre une autre demande, sans reprendre les photos', async () => {
    await rangerPhotosRobot(admin(), 'w1', CONV, [await photo()])
    await enregistrerDemandeRobot(admin(), 'w1', CONV, DEMANDE, ESSAI)
    tables.demandes_devis[0].statut = 'devis_envoye'
    expect(await enregistrerDemandeRobot(admin(), 'w1', CONV, { ...DEMANDE, objet: 'Tapis' }, { telephone: '0600000000', essai: false })).toMatchObject({ nouvelle: true, photos: 0 })
    expect(tables.demandes_devis[0]).toMatchObject({ objet: 'Canapé' })
    expect(tables.demandes_devis[1]).toMatchObject({ source: 'WhatsApp', reference_externe: `robot:${CONV}:2`, telephone: '0600000000' })
  })
  it('refuse ce qui n’est pas une photo, une treizième photo, et une conversation inventée', async () => {
    expect(await rangerPhotosRobot(admin(), 'w1', CONV, [new TextEncoder().encode('<script>alert(1)</script>')])).toMatchObject({ statut: 400 })
    fichiers = Array.from({ length: 12 }, (_, i) => `w1/robot/${CONV}/${i}.webp`)
    expect(await rangerPhotosRobot(admin(), 'w1', CONV, [await photo()])).toMatchObject({ statut: 409 })
    expect(await rangerPhotosRobot(admin(), 'w1', '../w2', [await photo()])).toMatchObject({ statut: 400 })
  })
  it('efface les photos restées sans demande après 30 jours, et tout le dossier d’un compte supprimé', async () => {
    const maintenant = Date.parse('2027-03-01T00:00:00Z'), vieux = maintenant - 31 * 86_400_000
    fichiers = [`w1/robot/${CONV}/${vieux}-0-a.webp`, `w1/robot/${AUTRE}/${vieux}-0-a.webp`, `w1/robot/recente/${maintenant - 1000}-0-a.webp`, 'w2/robot/x/1-0-a.webp']
    tables.demandes_devis = [{ id: 'd', washer_id: 'w1', reference_externe: `robot:${AUTRE}`, photos: [] }]
    expect(await purgerPhotosRobot(admin(), undefined, maintenant)).toBe(true)
    expect(fichiers.map(f => f.split('/')[2])).toEqual([AUTRE, 'recente', 'x'])
    expect(await purgerPhotosRobot(admin(), 'w1', maintenant)).toBe(true)
    expect(fichiers).toEqual(['w2/robot/x/1-0-a.webp'])
  })
})
