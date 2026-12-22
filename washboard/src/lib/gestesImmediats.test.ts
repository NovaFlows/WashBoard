import { describe, expect, it } from 'vitest'
import { creerFileParId, creerSuiviGestes } from './gestesImmediats'

type Rdv = { id: string; status: string; heure: string; notes: string | null }
const rdv: Rdv = { id: 'a', status: 'pending', heure: '09:00', notes: null }

describe('creerSuiviGestes', () => {
  it('remet l’ancienne valeur après un refus', () => {
    const s = creerSuiviGestes<Rdv>()
    const g = s.commencer(rdv, { status: 'confirmed' })
    expect(s.echouer(g)).toEqual({ status: 'pending' })
  })

  it('remet la dernière valeur ACCEPTÉE quand deux déplacements de suite échouent', () => {
    const s = creerSuiviGestes<Rdv>()
    const un = s.commencer(rdv, { heure: '10:00' })
    const deux = s.commencer({ ...rdv, heure: '10:00' }, { heure: '11:00' })
    expect(s.echouer(un)).toEqual({}) // l'écran montre déjà 11:00 : rien à remettre
    expect(s.echouer(deux)).toEqual({ heure: '09:00' })
  })

  it('remet le premier déplacement si seul le second échoue', () => {
    const s = creerSuiviGestes<Rdv>()
    const un = s.commencer(rdv, { heure: '10:00' })
    const deux = s.commencer({ ...rdv, heure: '10:00' }, { heure: '11:00' })
    s.reussir(un)
    expect(s.echouer(deux)).toEqual({ heure: '10:00' })
  })

  it('ne mélange ni les champs ni les rendez-vous', () => {
    const s = creerSuiviGestes<Rdv>()
    const confirme = s.commencer(rdv, { status: 'confirmed' })
    const deplace = s.commencer({ ...rdv, status: 'confirmed' }, { heure: '10:00' })
    const autre = s.commencer({ ...rdv, id: 'b' }, { status: 'confirmed' })
    s.reussir(deplace)
    s.reussir(autre)
    expect(s.echouer(confirme)).toEqual({ status: 'pending' })
  })

  it('repart de la valeur affichée une fois tout accepté', () => {
    const s = creerSuiviGestes<Rdv>()
    s.reussir(s.commencer(rdv, { heure: '10:00' }))
    expect(s.echouer(s.commencer({ ...rdv, heure: '10:00' }, { heure: '12:00' }))).toEqual({ heure: '10:00' })
  })
})

describe('creerFileParId', () => {
  it('garde l’ordre pour un même rendez-vous, même après un échec, sans retenir les autres', async () => {
    const enFile = creerFileParId(), ordre: string[] = []
    const attendre = (ms: number) => new Promise(r => setTimeout(r, ms))
    const un = enFile('a', async () => { await attendre(20); ordre.push('a1'); throw new Error('refus') })
    const deux = enFile('a', async () => { ordre.push('a2'); return 2 })
    const autre = enFile('b', async () => { ordre.push('b1') })
    await expect(un).rejects.toThrow('refus')
    expect(await deux).toBe(2)
    await autre
    expect(ordre).toEqual(['b1', 'a1', 'a2'])
  })
})
