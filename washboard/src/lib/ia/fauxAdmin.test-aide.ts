// Base en mémoire pour les tests de `lib/ia` : juste les filtres utilisés, vraiment appliqués (un filtre oublié se voit).
type L = Record<string, unknown>
export function fauxAdmin(tables: Record<string, L[]>, pannes: string[] = []) {
  let n = 0
  const from = (table: string) => {
    const filtres: ((l: L) => boolean)[] = []
    let mode: 'lire' | 'maj' | 'ajout' | 'retrait' = 'lire', valeurs: L = {}, seul = false, compte = false
    const cmp = (f: (a: string, b: string) => boolean) => (c: string, v: unknown) => { filtres.push(l => f(String(l[c]), String(v))); return q }
    const executer = () => {
      if (pannes.includes(table)) return { data: null, error: { code: 'XX000', message: 'panne' }, count: null }
      const lignes = (tables[table] ??= [])
      if (mode === 'ajout') { const l = { id: `n${++n}`, cree_le: '2026-12-26T10:00:00.000Z', ...valeurs }; lignes.push(l); return { data: l, error: null } }
      const vus = lignes.filter(l => filtres.every(f => f(l)))
      if (mode === 'retrait') { tables[table] = lignes.filter(l => !vus.includes(l)); return { data: null, error: null } }
      if (mode === 'maj') vus.forEach(l => Object.assign(l, valeurs))
      return { data: seul ? vus[0] ?? null : vus, error: null, count: compte ? vus.length : null }
    }
    const q: Record<string, unknown> = {
      select: (_: string, o?: { count?: string }) => { compte = !!o?.count; return q },
      insert: (v: L) => { mode = 'ajout'; valeurs = v; return q },
      update: (v: L) => { mode = 'maj'; valeurs = v; return q },
      delete: () => { mode = 'retrait'; return q },
      in: (c: string, v: unknown[]) => { filtres.push(l => v.includes(l[c])); return q },
      upsert: (v: L | L[], o: { onConflict: string }) => {
        if (Array.isArray(v)) return Promise.all(v.map(x => (from(table).upsert as (x: L, o: unknown) => Promise<unknown>)(x, o))).then(() => ({ data: null, error: pannes.includes(table) ? { code: 'XX000', message: 'panne' } : null }))
        const deja = (tables[table] ??= []).find(l => o.onConflict.split(',').every(c => l[c] === v[c]))
        mode = deja ? 'maj' : 'ajout'; valeurs = v
        if (deja) filtres.push(l => l === deja)
        return q
      },
      eq: (c: string, v: unknown) => { filtres.push(l => l[c] === v); return q },
      neq: (c: string, v: unknown) => { filtres.push(l => l[c] !== v); return q },
      is: (c: string, v: null) => { filtres.push(l => (l[c] ?? null) === v); return q },
      not: (c: string) => { filtres.push(l => (l[c] ?? null) !== null); return q },
      gt: cmp((a, b) => a > b), gte: cmp((a, b) => a >= b), lt: cmp((a, b) => a < b), lte: cmp((a, b) => a <= b),
      order: () => q, limit: () => q, range: () => q,
      maybeSingle: () => { seul = true; return q }, single: () => { seul = true; return q },
      then: (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => Promise.resolve(executer()).then(ok, ko),
    }
    return q
  }
  /** `ajouter_usage_equipe` : la seule fonction de la base utilisée ici, elle additionne la dépense du jour. */
  const rpc = async (_: string, p: L) => {
    if (pannes.includes('rpc')) return { data: null, error: { code: 'XX000', message: 'panne' } }
    const lignes = (tables.usage_equipe_ia ??= [])
    let l = lignes.find(x => x.washer_id === p.p_washer_id && x.jour === p.p_jour)
    if (!l) lignes.push(l = { washer_id: p.p_washer_id, jour: p.p_jour, montant: 0 })
    l.montant = Number(l.montant) + Number(p.p_montant)
    return { data: l.montant, error: null }
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { from, rpc } as any
}
