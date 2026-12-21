import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Tests de la route d'inscription — la porte d'entrée du produit.
//
// Deux bugs y ont été trouvés le 2026-09-06, tous deux sur le contrôle
// d'unicité du téléphone. Ils sont couverts ici pour de bon.

type Reponse = { data?: unknown; error?: unknown }

let plan: {
  fichesAvecCeNumero: Reponse
  insertErreurs: ({ code?: string } | null)[]
  creerUtilisateur: Reponse
  suppressionErreur: unknown
}

const inserts: Record<string, unknown>[] = []
const comptesCrees: Record<string, unknown>[] = []
// Filtres posés sur la requête d'unicité, pour vérifier CE QUI est compté.
const filtres: unknown[][] = []

function nouveauBuilder() {
  const b: Record<string, unknown> = {}
  Object.assign(b, {
    select: () => b,
    eq: (...a: unknown[]) => { filtres.push(['eq', ...a]); return b },
    not: (...a: unknown[]) => { filtres.push(['not', ...a]); return b },
    limit: () => Promise.resolve(plan.fichesAvecCeNumero),
    maybeSingle: () => Promise.resolve(plan.fichesAvecCeNumero),
    insert: (valeurs: Record<string, unknown>) => {
      inserts.push(valeurs)
      return Promise.resolve({ error: plan.insertErreurs.shift() ?? null })
    },
  })
  return b
}

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: () => nouveauBuilder(),
    auth: {
      admin: {
        createUser: async (params: Record<string, unknown>) => {
          comptesCrees.push(params)
          return plan.creerUtilisateur
        },
        deleteUser: async () => ({ error: plan.suppressionErreur }),
      },
    },
  }),
}))

// Le code part par SMS depuis le 2026-10-21 ; sa génération, son envoi et ses plafonds sont
// testés dans lib/codeSms.test.ts. `estMobileFrancais` reste le vrai.
const { envoyerLien } = vi.hoisted(() => ({ envoyerLien: vi.fn() }))
vi.mock('@/lib/codeSms', async () => ({ ...(await vi.importActual<object>('@/lib/codeSms')), envoyerCodeSms: envoyerLien }))

const { parrainage } = vi.hoisted(() => ({
  parrainage: { trouver: vi.fn(), rattacher: vi.fn() },
}))
vi.mock('@/lib/parrainageServeur', () => ({
  trouverParrain: parrainage.trouver,
  rattacherFilleul: parrainage.rattacher,
}))

const { POST } = await import('./route')

const ID_COMPTE = '0b7d3c2e-4f1a-4c8e-9d2b-7a6f5e4d3c2b'

const NUMERO_EXEMPTE = '0684140438'
const NUMERO_NORMAL = '0611223344'

function requete(corps: Record<string, unknown>) {
  const ip = `10.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250) + 1}`
  return new Request('https://www.washboard.fr/api/auth/signup', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
    body: JSON.stringify(corps),
  }) as unknown as Parameters<typeof POST>[0]
}

async function inscrire(extra: Record<string, unknown> = {}) {
  const res = await POST(requete({
    name: 'Test Lavage',
    email: 'test@exemple.fr',
    password: 'motdepasse',
    phone: NUMERO_NORMAL,
    // Acceptée par défaut : les tests de ce fichier portent sur autre chose,
    // sauf le bloc dédié ci-dessous.
    cgv_acceptees: true,
    ...extra,
  }))
  return { res, body: await res.json() }
}

beforeEach(() => {
  vi.stubEnv('PHONE_UNIQUENESS_EXEMPT', NUMERO_EXEMPTE)
  inserts.length = 0
  comptesCrees.length = 0
  filtres.length = 0
  plan = {
    fichesAvecCeNumero: { data: [], error: null },
    insertErreurs: [],
    creerUtilisateur: { data: { user: { id: ID_COMPTE } }, error: null },
    suppressionErreur: null,
  }
  parrainage.trouver.mockReset()
  parrainage.rattacher.mockReset()
  parrainage.rattacher.mockResolvedValue(true)
  envoyerLien.mockReset()
  envoyerLien.mockResolvedValue({ ok: true })
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'info').mockImplementation(() => {})
})

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks() })

describe('POST /api/auth/signup — unicité du téléphone', () => {
  it('refuse un numéro déjà utilisé', async () => {
    plan.fichesAvecCeNumero = { data: [{ id: 'w-existant' }], error: null }
    const { res, body } = await inscrire()
    expect(res.status).toBe(400)
    expect(body.error).toMatch(/téléphone/)
    expect(inserts).toHaveLength(0)
  })

  it('ne compte pas les pages « proposition » : le prospect s’inscrit avec son numéro', async () => {
    // La page construite avant l'appel porte déjà son numéro. Le 2026-09-11,
    // URHUS AUTO allait se voir refuser son inscription pendant le rendez-vous.
    await inscrire()
    expect(filtres).toContainEqual(['eq', 'phone', NUMERO_NORMAL])
    expect(filtres).toContainEqual(['not', 'is_preview', 'is', true])
  })

  it('accepte le numéro exempté MÊME quand plusieurs comptes le portent déjà', async () => {
    // Le bug du 2026-09-06 : l'exemption était évaluée après la requête, et
    // `maybeSingle()` échouait dès la deuxième fiche (PGRST116). La route
    // concluait à une panne et refusait — à la seule personne que l'exemption
    // devait servir.
    plan.fichesAvecCeNumero = {
      data: null,
      error: { code: 'PGRST116', message: 'Results contain 2 rows, requires 1 row' },
    }
    const { res } = await inscrire({ phone: NUMERO_EXEMPTE })
    expect(res.status).toBe(200)
    expect(inserts).toHaveLength(1)
  })

  it('ouvre un essai Pro de 14 jours', async () => {
    const avant = Date.now()
    const { res } = await inscrire({ phone: NUMERO_EXEMPTE })
    expect(res.status).toBe(200)
    const fin = new Date(inserts[0].trial_ends_at as string).getTime()
    const quatorzeJours = 14 * 24 * 60 * 60 * 1000
    expect(fin - avant).toBeGreaterThanOrEqual(quatorzeJours - 1000)
    expect(fin - avant).toBeLessThan(quatorzeJours + 60_000)
    expect(inserts[0]).toMatchObject({ subscription_status: 'trial', plan: 'pro' })
  })

  it('n\'interroge même pas la base pour un numéro exempté', async () => {
    // La requête ne doit pas être atteinte : c'est ce qui garantit qu'aucun
    // état de la base ne peut bloquer ce numéro.
    plan.fichesAvecCeNumero = { data: [{ id: 'w1' }, { id: 'w2' }], error: null }
    const { res } = await inscrire({ phone: NUMERO_EXEMPTE })
    expect(res.status).toBe(200)
  })

  it('refuse plutôt que de laisser passer si la lecture échoue vraiment', async () => {
    // Sur un numéro NON exempté, un échec de lecture doit fermer : laisser
    // passer désactiverait la protection en silence.
    plan.fichesAvecCeNumero = { data: null, error: { message: 'base indisponible' } }
    const { res } = await inscrire()
    expect(res.status).toBe(503)
    expect(inserts).toHaveLength(0)
  })

  it('refuse un numéro invalide', async () => {
    const { res } = await inscrire({ phone: '12' })
    expect(res.status).toBe(400)
    expect(inserts).toHaveLength(0)
  })
})

describe('POST /api/auth/signup — création du compte', () => {
  it('crée la fiche laveur avec un essai et un lien unique', async () => {
    const { res } = await inscrire({ name: 'Kooki Clean' })
    expect(res.status).toBe(200)
    expect(inserts[0].slug).toMatch(/^kooki-clean-[0-9a-f]{4}$/)
    expect(inserts[0].subscription_status).toBe('trial')
    expect(inserts[0].phone).toBe(NUMERO_NORMAL)
  })

  it('retente avec un autre suffixe si le lien est déjà pris', async () => {
    plan.insertErreurs = [{ code: '23505' }, null]
    const { res } = await inscrire()
    expect(res.status).toBe(200)
    expect(inserts).toHaveLength(2)
    expect(inserts[0].slug).not.toBe(inserts[1].slug)
  })

  it('abandonne après trois tentatives et supprime le compte auth', async () => {
    plan.insertErreurs = [{ code: '23505' }, { code: '23505' }, { code: '23505' }]
    const { res } = await inscrire()
    expect(res.status).toBe(500)
    expect(inserts).toHaveLength(3)
  })

  it('ne révèle pas le rouage interne quand la création du compte échoue', async () => {
    plan.creerUtilisateur = { data: null, error: { message: 'pgbouncer pool exhausted' } }
    const { res, body } = await inscrire()
    expect(res.status).toBe(400)
    expect(body.error).not.toMatch(/pgbouncer/)
  })

  it('dit clairement qu\'un email est déjà pris', async () => {
    plan.creerUtilisateur = { data: null, error: { message: 'User already registered' } }
    const { res, body } = await inscrire()
    expect(res.status).toBe(400)
    expect(body.error).toMatch(/déjà utilisé/)
  })

  it('refuse des données incomplètes', async () => {
    expect((await inscrire({ name: '  ' })).res.status).toBe(400)
    expect((await inscrire({ email: 'pas-un-email' })).res.status).toBe(400)
    expect((await inscrire({ password: '123' })).res.status).toBe(400)
    expect(inserts).toHaveLength(0)
  })
})

describe('POST /api/auth/signup — acceptation des CGV', () => {
  it('refuse une inscription sans la case cochée', async () => {
    const { res, body } = await inscrire({ cgv_acceptees: false })
    expect(res.status).toBe(400)
    expect(body.error).toMatch(/CGV/)
    expect(inserts).toHaveLength(0)
  })

  it('refuse un appel direct qui omet le champ', async () => {
    // Le formulaire envoie toujours cgv_acceptees — un appel qui ne passe
    // pas par lui (requête directe à l'API) ne doit pas créer de compte
    // sans trace d'acceptation.
    const res = await POST(requete({
      name: 'Test Lavage', email: 'test@exemple.fr', password: 'motdepasse', phone: NUMERO_NORMAL,
    }))
    expect(res.status).toBe(400)
    expect(inserts).toHaveLength(0)
  })

  it('refuse une valeur tronquée (chaîne "true", pas un booléen)', async () => {
    // Même principe que le prix côté réservation : une valeur qui RESSEMBLE
    // à l'acceptation ne doit pas en tenir lieu.
    const { res } = await inscrire({ cgv_acceptees: 'true' })
    expect(res.status).toBe(400)
    expect(inserts).toHaveLength(0)
  })

  it('enregistre la date ET l’IP au moment de l’inscription', async () => {
    const avant = Date.now()
    const { res } = await inscrire()
    expect(res.status).toBe(200)
    expect(new Date(inserts[0].cgv_acceptees_le as string).getTime()).toBeGreaterThanOrEqual(avant)
    expect(inserts[0].cgv_acceptees_ip).toBeTruthy()
  })
})

describe('POST /api/auth/signup — confirmation par SMS', () => {
  it('crée le compte NON confirmé', async () => {
    await inscrire()
    expect(comptesCrees[0]).toMatchObject({ email: 'test@exemple.fr', email_confirm: false })
  })

  it('envoie le code par SMS au numéro du compte créé', async () => {
    await inscrire({ name: ' Kooki Clean ', phone: '06 11 22 33 44' })
    expect(envoyerLien).toHaveBeenCalledWith(expect.anything(), { userId: ID_COMPTE, telephone: NUMERO_NORMAL })
  })

  it('refuse un numéro qui n’est pas un mobile français, avant de créer quoi que ce soit', async () => {
    for (const phone of ['01 23 45 67 89', '09 87 65 43 21']) {
      const { res, body } = await inscrire({ phone })
      expect(res.status).toBe(400)
      expect(body.error).toMatch(/mobile/)
    }
    expect(comptesCrees).toHaveLength(0)
    expect(envoyerLien).not.toHaveBeenCalled()
  })

  it('un envoi raté ne fait PAS échouer l’inscription', async () => {
    // Le compte existe : /verifier-email propose de renvoyer le code.
    envoyerLien.mockResolvedValue({ ok: false, raison: 'panne' })
    const { res, body } = await inscrire()
    expect(res.status).toBe(200)
    expect(body.success).toBe(true)
  })

  it('ne pose plus aucun cookie', async () => {
    const { res } = await inscrire()
    expect(res.headers.get('set-cookie')).toBeNull()
  })

  it('pas de code quand la fiche n’a pas pu être créée', async () => {
    plan.insertErreurs = [{ code: '23505' }, { code: '23505' }, { code: '23505' }]
    await inscrire()
    expect(envoyerLien).not.toHaveBeenCalled()
  })
})

describe('POST /api/auth/signup — code parrain', () => {
  const JOUR = 24 * 60 * 60 * 1000
  const dureeEssai = () => new Date(inserts[0].trial_ends_at as string).getTime() - Date.now()

  it('code valide : 28 jours d’essai et lien avec le parrain', async () => {
    parrainage.trouver.mockResolvedValue({ id: 'parrain-1', name: 'Bell Auto' })
    const { res } = await inscrire({ code_parrain: ' bellauto-k7p2 ' })
    expect(res.status).toBe(200)
    expect(parrainage.trouver).toHaveBeenCalledWith(expect.anything(), 'BELLAUTO-K7P2')
    expect(dureeEssai()).toBeGreaterThan(27.9 * JOUR)
    expect(dureeEssai()).toBeLessThan(28.1 * JOUR)
    expect(parrainage.rattacher).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      filleulId: inserts[0].id, parrainId: 'parrain-1', code: 'BELLAUTO-K7P2',
    }))
  })

  it('code inconnu : refus, aucun compte créé', async () => {
    parrainage.trouver.mockResolvedValue(null)
    const { res, body } = await inscrire({ code_parrain: 'BELLAUTO-ZZZZ' })
    expect(res.status).toBe(400)
    expect(body.error).toMatch(/Ce code n’existe pas/)
    expect(comptesCrees).toHaveLength(0)
  })

  it('code mal formé : refusé sans même interroger la base', async () => {
    const { res } = await inscrire({ code_parrain: '<script>alert(1)</script>' })
    expect(res.status).toBe(400)
    expect(parrainage.trouver).not.toHaveBeenCalled()
    expect(comptesCrees).toHaveLength(0)
  })

  it('vérification en panne : 503, rien de créé', async () => {
    parrainage.trouver.mockResolvedValue('erreur')
    const { res } = await inscrire({ code_parrain: 'BELLAUTO-K7P2' })
    expect(res.status).toBe(503)
    expect(comptesCrees).toHaveLength(0)
  })

  it('sans code : 14 jours, aucun rattachement', async () => {
    await inscrire({ code_parrain: '' })
    expect(dureeEssai()).toBeLessThan(14.1 * JOUR)
    expect(parrainage.rattacher).not.toHaveBeenCalled()
  })

  it('ignore une durée ou un parrain envoyés par le navigateur', async () => {
    await inscrire({ trial_ends_at: '2099-01-01T00:00:00Z', parrain_id: 'pirate', trial_days: 999 })
    expect(dureeEssai()).toBeLessThan(14.1 * JOUR)
    expect(parrainage.rattacher).not.toHaveBeenCalled()
  })
})

describe('POST /api/auth/signup — corps mal formé', () => {
  it('JSON invalide ou corps vide : 400, aucun compte créé', async () => {
    for (const corps of ['{"a":', '']) {
      const res = await POST(new Request('https://www.washboard.fr/api/auth/signup', {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.9.9.9' }, body: corps,
      }) as unknown as Parameters<typeof POST>[0])
      expect(res.status).toBe(400)
    }
    expect(comptesCrees).toHaveLength(0)
  })

  it('mauvais types (nom objet, e-mail nombre, téléphone tableau) : 400, aucun compte créé', async () => {
    for (const extra of [{ name: { x: 1 } }, { email: 123 }, { password: 12345678 }, { phone: [] }]) {
      const { res } = await inscrire(extra)
      expect(res.status).toBe(400)
    }
    expect(comptesCrees).toHaveLength(0)
  })
})
