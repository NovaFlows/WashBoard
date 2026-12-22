import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/components/i18n/I18nProvider', () => ({ useT: () => (s: string) => s }))
vi.mock('next/navigation', () => ({ usePathname: () => '/dashboard' }))

import { RobotWashE } from './RobotWashE'
import WashEIntro from './WashEIntro'
import WashE from './WashE'

// Rendu serveur seulement (pas de navigateur dans cette configuration) : ce que Wash-E montre avant toute interaction.
describe('Wash-E, rendu', () => {
  it('le robot se dessine, avec ou sans nom accessible', () => {
    expect(renderToStaticMarkup(createElement(RobotWashE, { size: 40 }))).toContain('aria-hidden')
    expect(renderToStaticMarkup(createElement(RobotWashE, { size: 40, label: 'Wash-E' }))).toContain('aria-label="Wash-E"')
  })
  it('la présentation commence par « Salut ! Moi c’est Wash-E. », mot par mot', () => {
    const html = renderToStaticMarkup(createElement(WashEIntro, { bureau: true, onFin: () => {} }))
    for (const mot of ['Salut', '!', 'Moi', 'Wash-E.']) expect(html).toContain(mot)
    expect(html).toContain('Suivant')
    expect(html).toContain('Passer')
  })
  it('rien du tout tant que le compte n’est pas dans la liste ouverte', () => {
    expect(renderToStaticMarkup(createElement(WashE, { slug: 'un-autre-laveur', bureau: true, offre: 'Pro' }))).toBe('')
    expect(renderToStaticMarkup(createElement(WashE, { slug: null, bureau: false, offre: 'Pro' }))).toBe('')
  })
  it('sur le compte de test, rien n’apparaît avant que la décision navigateur soit prise (pas d’écart serveur / navigateur)', () => {
    expect(renderToStaticMarkup(createElement(WashE, { slug: 'autonettoyage', bureau: true, offre: 'Pro' }))).not.toContain('Ouvrir Wash-E')
  })
})
