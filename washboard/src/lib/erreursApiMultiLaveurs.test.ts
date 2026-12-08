import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { en } from './i18n/dictionnaires/en'
import { es } from './i18n/dictionnaires/es'
import { de } from './i18n/dictionnaires/de'

// Les messages d'erreur du multi-laveurs sont écrits en français dans l'API, puis traduits côté écran par
// `t(j.error)`. Une phrase absente du dictionnaire s'afficherait en français à un manager anglophone : ce test
// relit les routes et vérifie que chaque message a sa traduction en anglais, espagnol et allemand.

const RACINE = join(__dirname, '..')
const FICHIERS = [
  'app/api/equipe/membres/route.ts',
  'app/api/equipe/membres/[id]/route.ts',
  'app/api/bookings/[id]/assignation/route.ts',
  'app/api/bookings/[id]/intervertir/route.ts',
  'app/api/employe/rdv/[id]/avancement/route.ts',
  'app/api/employe/google-agenda/route.ts',
  'lib/requireManager.ts',
]

function messages(fichier: string): string[] {
  const source = readFileSync(join(RACINE, fichier), 'utf-8')
  const trouves: string[] = []
  for (const m of source.matchAll(/error:\s*'((?:[^'\\]|\\.)*)'/g)) trouves.push(m[1].replace(/\\'/g, "'"))
  for (const m of source.matchAll(/error:\s*`([^`$]*)`/g)) trouves.push(m[1])
  return trouves
}

describe('messages d’erreur de l’API multi-laveurs', () => {
  it('les routes contiennent bien des messages à vérifier (garde-fou du test lui-même)', () => {
    expect(FICHIERS.flatMap(messages).length).toBeGreaterThan(10)
  })

  it('aucun message ne porte de variable : il doit pouvoir servir de clé de dictionnaire telle quelle', () => {
    for (const f of FICHIERS) {
      const source = readFileSync(join(RACINE, f), 'utf-8')
      expect(source, f).not.toMatch(/error:\s*`[^`]*\$\{/)
    }
  })

  for (const [langue, dico] of [['en', en], ['es', es], ['de', de]] as const) {
    it(`chaque message est traduit en ${langue}`, () => {
      const manquants = FICHIERS.flatMap(messages).filter(m => !(dico as Record<string, string>)[m])
      expect([...new Set(manquants)]).toEqual([])
    })
  }
})
