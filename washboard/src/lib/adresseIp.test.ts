import { describe, it, expect } from 'vitest'
import { adresseIpPrivee } from './adresseIp'

describe('adresseIpPrivee (F17)', () => {
  it.each([
    '127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1',
    '192.0.0.8', '192.0.2.1', '::1', '::', '[::1]', 'fd00::1', 'fe80::1', 'ff02::1',
    '::ffff:7f00:1', '::ffff:a9fe:a9fe', '::ffff:127.0.0.1', '::ffff:10.0.0.1', '64:ff9b::a9fe:a9fe',
    'pas-une-ip', '',
  ])('refuse %s', ip => expect(adresseIpPrivee(ip)).toBe(true))

  it.each(['93.184.216.34', '8.8.8.8', '192.0.78.24', '2606:4700:4700::1111', '::ffff:8.8.8.8'])('accepte %s', ip => {
    expect(adresseIpPrivee(ip)).toBe(false)
  })
})
