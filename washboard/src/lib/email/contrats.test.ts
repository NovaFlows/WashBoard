import { beforeEach, describe, expect, it, vi } from 'vitest'

const { envoyer } = vi.hoisted(() => ({ envoyer: vi.fn() }))
vi.mock('resend', () => ({ Resend: class { emails = { send: envoyer } } }))

import { sendContratArrete, sendContratASigner, sendContratSigne, sendLaveurContrat } from './index'

const commun = { prestation: 'Lavage <b>complet</b>', rythme: 'Chaque mois', prix: '76 € par passage' }
const client = { ...commun, to: 'marie@exemple.fr', clientName: 'Marie <i>', washerName: 'Éclat Mobile', lien: 'https://exemple.fr/contrat/1?j=x' }
const dernier = () => envoyer.mock.calls.at(-1)![0] as { html: string; replyTo?: string; attachments?: { filename: string }[] }

beforeEach(() => { envoyer.mockReset().mockResolvedValue({ data: { id: '1' }, error: null }) })

describe('e-mails des contrats', () => {
  it('à signer : le lien y est, et rien de saisi ne devient du HTML', async () => {
    await sendContratASigner({ ...client, washerEmail: 'laveur@exemple.fr' })
    expect(dernier()).toMatchObject({ to: 'marie@exemple.fr', replyTo: 'laveur@exemple.fr' })
    expect(dernier().html).toContain('https://exemple.fr/contrat/1?j=x')
    expect(dernier().html).toContain('Marie &lt;i&gt;')
    expect(dernier().html).not.toContain('<b>complet</b>')
  })

  it('signé : PDF joint, et l’arrêt en ligne n’est annoncé que s’il est permis', async () => {
    await sendContratSigne({ ...client, arret: true, dates: ['samedi 13 février'], piece: { nom: 'contrat.pdf', contenu: Buffer.from('x') } })
    expect(dernier().attachments).toMatchObject([{ filename: 'contrat.pdf' }])
    expect(dernier().html).toContain('tout arrêter')
    expect(dernier().html).toContain('samedi 13 février')
    await sendContratSigne({ ...client, arret: false, dates: [], piece: null })
    expect(dernier().attachments).toBeUndefined()
    expect(dernier().html).not.toContain('tout arrêter')
    expect(dernier().html).not.toContain('joint à ce message')
  })

  it('arrêté : dit quel lavage est maintenu', async () => {
    const p = { to: 'marie@exemple.fr', clientName: 'Marie', washerName: 'Éclat Mobile', prestation: 'Lavage' }
    await sendContratArrete({ ...p, par: 'client', gardes: ['samedi 9 janvier à 10:00'] })
    expect(dernier().html).toContain('samedi 9 janvier à 10:00')
    await sendContratArrete({ ...p, par: 'laveur', gardes: [] })
    expect(dernier().html).toContain('a arrêté votre contrat')
  })

  it('au laveur : les dates à placer', async () => {
    const p = { ...commun, to: 'laveur@exemple.fr', washerName: 'Éclat Mobile', clientName: 'Marie', clientPhone: '+33611111111' }
    await sendLaveurContrat({ ...p, moment: 'signe', aPlacer: ['samedi 6 février 2027'] })
    expect(dernier().html).toContain('samedi 6 février 2027')
    await sendLaveurContrat({ ...p, clientPhone: null, moment: 'refuse', aPlacer: [] })
    expect(dernier().html).not.toContain('samedi 6 février 2027')
  })
})
