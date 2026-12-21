import { NextResponse } from 'next/server'

// Corps JSON d'une requête s'il s'agit d'un objet ; sinon `null` (corps vide, JSON invalide,
// tableau ou valeur simple). La route répond alors 400 au lieu de laisser l'exception
// remonter en 500.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type CorpsJson = Record<string, any>

export async function corpsJson(req: Request): Promise<CorpsJson | null> {
  const corps: unknown = await req.json().catch(() => null)
  return corps !== null && typeof corps === 'object' && !Array.isArray(corps) ? corps as CorpsJson : null
}

export function requeteInvalide() {
  return NextResponse.json({ error: 'Requête invalide' }, { status: 400 })
}

// Identifiant d'adresse qui n'a pas la forme d'un UUID : rien à trouver en base.
export function introuvable() {
  return NextResponse.json({ error: 'Introuvable' }, { status: 404 })
}
