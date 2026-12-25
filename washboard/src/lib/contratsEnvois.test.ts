import { beforeEach, describe, expect, it, vi } from 'vitest'

// Les messages d'un contrat : un envoi raté laisse une trace et ne casse jamais la suite.

const m = vi.hoisted(() => ({
  sendContratASigner: vi.fn(), sendContratSigne: vi.fn(), sendContratArrete: vi.fn(), sendLaveurContrat: vi.fn(),
  notifier: vi.fn(), erreur: vi.fn(), lien: vi.fn(),
}))
vi.mock('@/lib/email', () => ({
  sendContratASigner: m.sendContratASigner, sendContratSigne: m.sendContratSigne, sendContratArrete: m.sendContratArrete, sendLaveurContrat: m.sendLaveurContrat,
}))
vi.mock('@/lib/push', () => ({ notifierLaveur: m.notifier }))
vi.mock('@/lib/logger', () => ({ logger: { error: m.erreur, warn: vi.fn(), info: vi.fn() } }))
vi.mock('@/lib/bookingToken', () => ({ lienContrat: m.lien }))

import type { SupabaseClient } from '@supabase/supabase-js'
import { envoyerASigner, prevenirArret, prevenirLavage, prevenirRefus } from '@/lib/contratsEnvois'
import type { Contrat, LaveurContrat } from '@/lib/contratsServeur'

const admin = (email: string | null) => ({ auth: { admin: { getUserById: async () => ({ data: { user: email ? { email } : null } }) } } }) as unknown as SupabaseClient
const laveur = { id: 'l1', user_id: 'u1', name: 'Éclat Mobile' } as LaveurContrat
const contrat = (plus: Partial<Contrat> = {}) => ({
  id: 'c1234567-0000', nom: 'Marie Dupont', entreprise: null, email: 'marie@exemple.fr', telephone: '+33612345678',
  prestation: 'Lavage complet', rythme: 'mois', prix: 80, forfait: false, ...plus,
}) as Contrat

beforeEach(() => {
  vi.clearAllMocks()
  for (const f of [m.sendContratASigner, m.sendContratSigne, m.sendContratArrete, m.sendLaveurContrat]) f.mockResolvedValue({ error: null })
  m.notifier.mockResolvedValue(undefined)
  m.lien.mockReturnValue('https://exemple.fr/contrat/c1')
})

describe('envoyerASigner', () => {
  it('envoie le lien et répond vrai', async () => {
    expect(await envoyerASigner(admin('laveur@exemple.fr'), contrat(), laveur)).toBe(true)
    expect(m.sendContratASigner).toHaveBeenCalledWith(expect.objectContaining({ to: 'marie@exemple.fr', washerEmail: 'laveur@exemple.fr', lien: 'https://exemple.fr/contrat/c1' }))
  })
  it('répond faux sans adresse ou sans lien', async () => {
    expect(await envoyerASigner(admin(null), contrat({ email: '' }), laveur)).toBe(false)
    m.lien.mockReturnValue(null)
    expect(await envoyerASigner(admin(null), contrat(), laveur)).toBe(false)
    expect(m.sendContratASigner).not.toHaveBeenCalled()
  })
  it('répond faux et garde une trace quand le service d’e-mail refuse', async () => {
    m.sendContratASigner.mockResolvedValue({ error: { message: 'adresse refusée' } })
    expect(await envoyerASigner(admin(null), contrat(), laveur)).toBe(false)
    expect(m.erreur).toHaveBeenCalledWith('contrats.envoi.a_signer_failed', { contratId: 'c1234567-0000' }, expect.any(Error))
  })
})

describe('prevenirRefus', () => {
  it('prévient le laveur par e-mail et sur son téléphone, au nom de l’entreprise', async () => {
    await prevenirRefus(admin('laveur@exemple.fr'), contrat({ entreprise: 'Garage Central', telephone: '' }), laveur)
    expect(m.sendLaveurContrat).toHaveBeenCalledWith(expect.objectContaining({ moment: 'refuse', clientName: 'Garage Central', clientPhone: null }))
    expect(m.notifier).toHaveBeenCalledWith('l1', expect.objectContaining({ title: 'Contrat refusé' }))
  })
  it('garde la notification quand le laveur n’a pas d’adresse', async () => {
    await prevenirRefus(admin(null), contrat(), laveur)
    expect(m.sendLaveurContrat).not.toHaveBeenCalled()
    expect(m.notifier).toHaveBeenCalledOnce()
  })
})

describe('prevenirArret', () => {
  it('arrêt par le client : les deux sont prévenus', async () => {
    await prevenirArret(admin('laveur@exemple.fr'), contrat(), laveur, 'Europe/Paris', 'client', [{ scheduled_at: '2027-02-01T09:00:00Z' }])
    expect(m.sendContratArrete.mock.calls[0][0].gardes[0]).toContain('10:00')
    expect(m.sendLaveurContrat).toHaveBeenCalledWith(expect.objectContaining({ moment: 'arrete' }))
    expect(m.notifier.mock.calls[0][1].body).toContain('Marie Dupont · ')
  })
  it('arrêt par le laveur : lui n’est pas notifié de son propre geste', async () => {
    await prevenirArret(admin('laveur@exemple.fr'), contrat(), laveur, 'Europe/Paris', 'laveur', [])
    expect(m.sendContratArrete).toHaveBeenCalledOnce()
    expect(m.sendLaveurContrat).not.toHaveBeenCalled()
    expect(m.notifier).not.toHaveBeenCalled()
  })
  it('sans e-mail ni téléphone du client, la notification part quand même', async () => {
    await prevenirArret(admin(null), contrat({ email: '', telephone: '' }), laveur, 'Europe/Paris', 'client', [])
    expect(m.sendContratArrete).not.toHaveBeenCalled()
    expect(m.notifier.mock.calls[0][1].body).not.toContain(' · ')
  })
})

describe('prevenirLavage', () => {
  it('dit l’ancienne et la nouvelle date, dans le fuseau du laveur', async () => {
    await prevenirLavage(contrat(), laveur, 'America/Cayenne', 'deplace', '2027-02-01T12:00:00Z', '2027-02-02T13:00:00Z')
    expect(m.notifier.mock.calls[0][1].body).toMatch(/09:00.*10:00/)
  })
  it('un lavage sauté ne parle que de sa date, et un échec ne lève pas', async () => {
    m.notifier.mockRejectedValue(new Error('hors ligne'))
    await prevenirLavage(contrat(), laveur, 'Europe/Paris', 'saute', '2027-02-01T09:00:00Z')
    expect(m.notifier.mock.calls[0][1].title).toBe('❌ Lavage sauté')
    expect(m.erreur).toHaveBeenCalled()
  })
})
