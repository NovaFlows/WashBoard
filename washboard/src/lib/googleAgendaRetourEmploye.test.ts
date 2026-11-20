import { describe, expect, it } from 'vitest'
import {
  destinationRetourEmploye, etatConnexionGoogle, etatConnexionGoogleEmploye, retourVersAgenda, retourVersEmploye,
} from './googleAgendaRetour'

// Connexion Google Agenda lancée par un employé : l'état porte la marque « .employe », relue au retour, et ramène
// vers son agenda (/employe) avec l'issue. Les deux marques ne se confondent pas.

describe('connexion Google Agenda d’un employé', () => {
  const hex = 'cd34'.repeat(16)

  it('l’état porte la marque employé et s’y relit', () => {
    const etat = etatConnexionGoogleEmploye(hex)
    expect(etat).toBe(`${hex}.employe`)
    expect(retourVersEmploye(etat)).toBe(true)
  })

  it('un état de manager (ou de la PWA) n’est jamais pris pour celui d’un employé, et inversement', () => {
    expect(retourVersEmploye(etatConnexionGoogle(hex, false))).toBe(false)
    expect(retourVersEmploye(etatConnexionGoogle(hex, true))).toBe(false)
    expect(retourVersAgenda(etatConnexionGoogleEmploye(hex))).toBe(false)
  })

  it('le retour ramène à l’agenda de l’employé avec l’issue', () => {
    expect(destinationRetourEmploye('https://x.fr', 'ok')).toBe('https://x.fr/employe?google=ok')
    expect(destinationRetourEmploye('https://x.fr', 'erreur')).toBe('https://x.fr/employe?google=erreur')
    expect(destinationRetourEmploye('https://x.fr', 'sans-jeton')).toBe('https://x.fr/employe?google=sans-jeton')
  })
})
