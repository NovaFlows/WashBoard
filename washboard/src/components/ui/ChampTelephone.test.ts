import { createElement } from 'react'
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import ChampTelephone from './ChampTelephone'

// Rendu serveur du champ : l'état initial, l'accessibilité et le silence d'une valeur enregistrée. Les
// interactions (frappe, collage, liste ouverte, Échap dans une feuille) sont jouées dans un vrai navigateur
// par e2e/champ-telephone.spec.ts : l'environnement de test ici n'a pas de DOM.

type Props = Parameters<typeof ChampTelephone>[0]
const rendre = (props: Partial<Props> = {}) =>
  renderToStaticMarkup(createElement(ChampTelephone, { id: 'tel', variante: 'public', codeParDefaut: 'FR', onChange: () => {}, ...props }))

describe('ChampTelephone, rendu initial', () => {
  it('deux cases côte à côte : un bouton indicatif et une case numéro, sans « + » à taper', () => {
    const html = rendre()
    expect(html).toContain('role="group"')
    expect(html).toContain('aria-labelledby="tel-label"')
    expect(html).toContain('>+33<')
    expect(html).toContain('placeholder="06 12 34 56 78"')
    expect(html).toContain('type="tel"')
    expect(html).toContain('inputMode="tel"')
    expect(html).toContain('autoComplete="tel-national"')
    expect(html).not.toContain('autoComplete="tel"')
    expect(html).toContain('id="tel"')
  })

  it('sans étiquette visible, la case numéro porte le libellé accessible, pas l’exemple', () => {
    const html = rendre({ libelleAccessible: 'Téléphone du client' })
    expect(html).toMatch(/<input[^>]*aria-label="Téléphone du client"/)
    expect(rendre()).not.toMatch(/<input[^>]*aria-label=/)
  })

  it('le bouton indicatif annonce le pays et épelle les chiffres', () => {
    const html = rendre()
    expect(html).toContain('aria-label="Indicatif : France, plus 3 3. Changer"')
    expect(html).toContain('aria-haspopup="dialog"')
    expect(html).toContain('aria-expanded="false"')
    expect(rendre({ codeParDefaut: 'LU' })).toContain('aria-label="Indicatif : Luxembourg, plus 3 5 2. Changer"')
  })

  it('le pays par défaut décide de l’indicatif et du placeholder', () => {
    const pf = rendre({ codeParDefaut: 'PF' })
    expect(pf).toContain('>+689<')
    expect(pf).toContain('placeholder="87 12 34 56"')
    expect(pf).toContain('>PF<')
    expect(rendre({ codeParDefaut: 'GF' })).toContain('placeholder="0694 12 34 56"')
  })

  it('une valeur enregistrée donne son pays et sa forme regroupée, pas ceux par défaut', () => {
    const html = rendre({ valeurInitiale: '0694123456', codeParDefaut: 'FR' })
    expect(html).toContain('>+594<')
    expect(html).toContain('value="0694 12 34 56"')
    expect(rendre({ valeurInitiale: '+32470123456' })).toContain('value="0470 12 34 56"')
  })

  it('une valeur enregistrée illisible reste telle quelle, sans erreur ni invalidité', () => {
    const html = rendre({ valeurInitiale: 'appeler Marie 06 12', codeParDefaut: 'BE' })
    expect(html).toContain('value="appeler Marie 06 12"')
    expect(html).toContain('>+32<')
    expect(html).not.toContain('aria-invalid')
    expect(html).not.toContain('Indiquez un numéro valide')
  })

  it('n’appelle jamais onChange au montage', () => {
    const onChange = vi.fn()
    rendre({ onChange, valeurInitiale: '0612345678' })
    rendre({ onChange, valeurInitiale: 'texte libre' })
    rendre({ onChange })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('pas d’erreur avant que la personne agisse : aucune alerte dans la page', () => {
    const html = rendre()
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain('aria-invalid')
    expect(html).not.toContain('aria-describedby')
  })

  it('un message du serveur est prioritaire, rattaché à la case et annoncé', () => {
    const html = rendre({ erreurExterne: 'Ce numéro est déjà utilisé.' })
    expect(html).toContain('Ce numéro est déjà utilisé.')
    expect(html).toContain('aria-invalid="true"')
    expect(html).toContain('aria-describedby="tel-erreur"')
  })

  it('un nom accessible remplace l’étiquette quand le parent n’en a pas', () => {
    const html = rendre({ libelleAccessible: 'Téléphone du client' })
    expect(html).toContain('aria-label="Téléphone du client"')
    expect(html).not.toContain('aria-labelledby')
  })

  it('un pays par défaut hors des pays autorisés retombe sur le premier autorisé', () => {
    const html = rendre({ codeParDefaut: 'PF', codesAutorises: ['FR', 'BE'] })
    expect(html).toContain('>+33<')
    expect(html).toContain('placeholder="06 12 34 56 78"')
  })

  it('porte la variante demandée sans y mêler la couleur du laveur en dur', () => {
    expect(rendre({ variante: 'v2' })).toContain('h-11')
    expect(rendre({ variante: 'public' })).toContain('min-h-12')
    expect(rendre({ variante: 'ancien', accent: '#ff0000' })).toContain('--tw-ring-color:#ff0000')
    expect(rendre({ variante: 'v2', accent: '#ff0000' })).not.toContain('#ff0000')
  })

  it('désactivé : les deux cases le sont', () => {
    const html = rendre({ disabled: true })
    expect((html.match(/disabled=""/g) ?? []).length).toBe(2)
  })

  it('le drapeau n’est jamais le seul nom du bouton : il est masqué aux lecteurs d’écran', () => {
    expect(rendre()).toMatch(/<svg[^>]*aria-hidden="true"/)
  })
})

describe('ChampTelephone, aide à l’indicatif', () => {
  const aide = { si: 'FR' as const, question: 'Ton numéro ne commence pas par +33 ?', action: 'Choisis ton indicatif.' }
  it('affiche la question et un bouton qui ouvre la liste tant que l’indicatif est celui demandé', () => {
    const html = rendre({ variante: 'entree', aideIndicatif: aide })
    expect(html).toContain('Ton numéro ne commence pas par +33 ?')
    expect(html).toMatch(/<button type="button" aria-haspopup="dialog"[^>]*>Choisis ton indicatif\.<\/button>/)
  })
  it('n’affiche rien sur un autre indicatif, ni sans aide demandée', () => {
    expect(rendre({ variante: 'entree', aideIndicatif: aide, codeParDefaut: 'RE' })).not.toContain('Choisis ton indicatif')
    expect(rendre({ variante: 'entree' })).not.toContain('Choisis ton indicatif')
  })
})
