import { describe, it, expect } from 'vitest'
import { smsClientAutorise } from './smsDestination'
import { normalizePhone } from './sms'
import { normalizePhone as canonique } from './phone'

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

describe('smsClientAutorise : écritures piégées', () => {
  it('0689 est un numéro français (outre-mer) : autorisé partout', () => {
    expect(smsClientAutorise(LAVEURS.FR, '0689123456')).toBe(true)
    expect(smsClientAutorise(LAVEURS.BE, '0689 12 34 56')).toBe(true)
  })

  it('+33 689 : numéro français, pas un territoire', () => {
    expect(smsClientAutorise(LAVEURS.FR, '+33 689 12 34 56')).toBe(true)
  })

  it('chiffres et plus pleine chasse : jamais vus comme un territoire', () => {
    expect(smsClientAutorise(LAVEURS.FR, '＋６８９８７１２３４５６')).toBe(true)
    expect(smsClientAutorise(LAVEURS.FR, '+６８９87123456')).toBe(true)
    expect(normalizePhone('＋６８９８７１２３４５６', { NEXT_PUBLIC_PAYS_INSCRIPTION: 'PF' })).toBeNull()
  })

  it('+(689) et +689 0 87… : refusés ou jamais envoyables', () => {
    const ouvert = { NEXT_PUBLIC_PAYS_INSCRIPTION: 'FR,PF,NC,WF,PM' }
    for (const brut of ['+(689) 87 12 34 56', '+689 0 87 12 34 56']) {
      expect(smsClientAutorise(LAVEURS.FR, brut) || normalizePhone(brut, ouvert) === null).toBe(true)
    }
  })

  it('tout numéro que normalizePhone rend en +689, +687, +681, +508 est refusé chez un laveur FR', () => {
    const ouvert = { NEXT_PUBLIC_PAYS_INSCRIPTION: 'FR,BE,CH,PF,NC,WF,PM' }
    const echantillon = [
      '+689 87 12 34 56', '00689 88 12 34 56', '+68989123456', '+689 40 12 34 56',
      '+687 75 12 34', '00687 90 12 34', '+687 82 12 34', '+687 20 12 34',
      '+681 72 12 34', '00681 82 12 34', '+681 83 12 34', '+681 50 12 34',
      '+508 55 12 34', '00508 55 12 34', '+508 41 12 34', '+508 2 12345',
      ' + 689 87 12 34 56', '+689-87-12-34-56', '+689.87.12.34.56',
    ]
    let rendus = 0
    for (const brut of echantillon) {
      const n = normalizePhone(brut, ouvert)
      if (n && /^\+(689|687|681|508)/.test(n)) {
        rendus++
        expect(smsClientAutorise(LAVEURS.FR, brut), brut).toBe(false)
      }
      const c = canonique(brut)
      if (c && /^\+(689|687|681|508)/.test(c)) expect(smsClientAutorise(LAVEURS.FR, brut), brut).toBe(false)
    }
    expect(rendus).toBeGreaterThan(8)
  })
})
