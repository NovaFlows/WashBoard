import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

// Garde-fou : un nouvel appelant de `sendSms` doit être examiné ici. Un envoi à un client passe par
// `smsClientAutorise` (verrou par pays) ; les autres ciblent le laveur lui-même ou un code d'inscription.
const RACINE = join(__dirname, '..')
const SANS_VERROU: Record<string, string> = {
  'app/api/test-sms/route.ts': 'SMS de test vers le numéro du laveur',
  'lib/codeSms.ts': "code d'inscription, gouverné par territoiresOuverts",
}
const AVEC_VERROU = ['app/api/cron/send-followups/route.ts', 'app/api/cron/send-reviews/route.ts']

function fichiers(dir: string): string[] {
  return readdirSync(dir).flatMap(nom => {
    const chemin = join(dir, nom)
    if (statSync(chemin).isDirectory()) return fichiers(chemin)
    return /\.tsx?$/.test(nom) && !/\.test\.tsx?$/.test(nom) ? [chemin] : []
  })
}

describe('appelants de sendSms', () => {
  const appelants = fichiers(RACINE)
    .filter(f => /\bsendSms\s*\(/.test(readFileSync(f, 'utf8')))
    .map(f => relative(RACINE, f).replace(/\\/g, '/'))
    .filter(f => f !== 'lib/sms.ts')
    .sort()

  it('la liste est connue', () => {
    expect(appelants).toEqual([...AVEC_VERROU, ...Object.keys(SANS_VERROU)].sort())
  })

  it('chaque envoi à un client passe par smsClientAutorise', () => {
    for (const f of AVEC_VERROU) expect(readFileSync(join(RACINE, f), 'utf8'), f).toMatch(/smsClientAutorise\s*\(/)
  })
})
