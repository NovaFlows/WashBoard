import { describe, it, expect } from 'vitest'
import { smsClientAutorise } from './smsDestination'
import { normalizePhone } from './sms'

const LAVEURS = { FR: '0612345678', BE: '+32470123456', PF: '+68987654321', NC: '+687751234' }
const CLIENTS = {
  FR: '0698765432', DOM: '0694123456', BE: '+32471234567', PF: '+68987123456', NC: '+687751234', WF: '+68172123456', PM: '+508551234',
}
// true : le SMS part (comme avant, ou même territoire). Seuls PF, NC, WF, PM sont verrouillés.
const ATTENDU: Record<keyof typeof LAVEURS, Record<keyof typeof CLIENTS, boolean>> = {
  FR: { FR: true, DOM: true, BE: true, PF: false, NC: false, WF: false, PM: false },
  BE: { FR: true, DOM: true, BE: true, PF: false, NC: false, WF: false, PM: false },
  PF: { FR: true, DOM: true, BE: true, PF: true, NC: false, WF: false, PM: false },
  NC: { FR: true, DOM: true, BE: true, PF: false, NC: true, WF: false, PM: false },
}

describe('smsClientAutorise : matrice laveur x client', () => {
  for (const [l, tel] of Object.entries(LAVEURS)) {
    for (const [c, client] of Object.entries(CLIENTS)) {
      it(`laveur ${l}, client ${c}`, () => {
        expect(smsClientAutorise(tel, client)).toBe(ATTENDU[l as keyof typeof LAVEURS][c as keyof typeof CLIENTS])
      })
    }
  }
})

describe('smsClientAutorise : cas limites', () => {
  it('autres destinations lointaines ou européennes : inchangées', () => {
    for (const client of ['+41791234567', '+352621123456', '+4915112345678', '+34612345678', '+14185551234', '+594694123456', '0612345678']) {
      expect(smsClientAutorise(LAVEURS.FR, client)).toBe(true)
    }
  })

  it('laveur sans téléphone lisible : territoires lointains verrouillés, le reste inchangé', () => {
    expect(smsClientAutorise(null, CLIENTS.PF)).toBe(false)
    expect(smsClientAutorise('', CLIENTS.PM)).toBe(false)
    expect(smsClientAutorise(undefined, CLIENTS.FR)).toBe(true)
  })

  it('formes de saisie : 00, espaces', () => {
    expect(smsClientAutorise(LAVEURS.FR, '00689 87 12 34 56')).toBe(false)
    expect(smsClientAutorise(LAVEURS.FR, ' + 687 75 12 34')).toBe(false)
    expect(smsClientAutorise('00689 87 65 43 21', '+689 87 12 34 56')).toBe(true)
  })

  it('numéro douteux vers un territoire lointain : verrouillé aussi', () => {
    expect(smsClientAutorise(LAVEURS.FR, '+689123')).toBe(false)
  })

  it('le verrou tient quand le territoire est ouvert', () => {
    const ouvert = { NEXT_PUBLIC_PAYS_INSCRIPTION: 'FR,BE,CH,PF,NC,WF,PM' }
    expect(normalizePhone(CLIENTS.PF)).toBeNull()
    expect(normalizePhone(CLIENTS.PF, ouvert)).toBe(CLIENTS.PF)
    expect(smsClientAutorise(LAVEURS.FR, CLIENTS.PF)).toBe(false)
    expect(smsClientAutorise(LAVEURS.BE, CLIENTS.NC)).toBe(false)
    expect(smsClientAutorise(LAVEURS.PF, CLIENTS.PF)).toBe(true)
    expect(normalizePhone(CLIENTS.PF, ouvert)).not.toBeNull()
  })
})
