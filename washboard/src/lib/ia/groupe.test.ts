import { describe, expect, it } from 'vitest'
import { EQUIPE_DE_DEPART } from './equipe'
import { toursPour } from './groupe'

describe('la discussion de toute l’équipe', () => {
  it('chacun reconnaît ses phrases, celles des autres lui sont racontées', () => {
    const marc = EQUIPE_DE_DEPART.find(m => m.id === 'chiffres')!
    const r = toursPour(marc, [
      { de: 'moi', texte: 'a' }, { de: 'collegue', texte: 'b', qui: 'chiffres' }, { de: 'collegue', texte: 'c', qui: 'prix' },
      { de: 'note', texte: 'Tu as proposé au laveur : X.', qui: 'prix' }, { de: 'note', texte: 'Tu as proposé au laveur : Y.', qui: 'chiffres' }, { de: 'collegue', texte: 'd', qui: 'parti' },
    ], EQUIPE_DE_DEPART)
    expect(r.slice(0, 6).map(t => `${t.de}|${t.texte}`)).toEqual(['moi|a', 'collegue|b', 'note|Sofia a répondu au laveur : c', 'note|Sofia a proposé au laveur : X.', 'note|Tu as proposé au laveur : Y.', 'note|Un collègue a répondu au laveur : d'])
    expect(r.at(-1)!.texte).toContain('à toi, Marc')
    expect(r.at(-1)!.texte).not.toContain('une partie')
    expect(toursPour(marc, [{ de: 'moi', texte: 'a' }], EQUIPE_DE_DEPART, 'combien ce mois-ci').at(-1)!.texte).toContain('une partie seulement du dernier message du laveur : « combien ce mois-ci »')
  })
})
