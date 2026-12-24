import { NextRequest, NextResponse } from 'next/server'
import { requireWasher } from '@/lib/requireWasher'
import { rateLimit, cleanupRateLimit } from '@/lib/rateLimit'
import { chercherFiches, proposerFiches, RECHERCHE_MAX, RECHERCHE_MIN } from '@/lib/ficheGoogle'

// Le laveur retrouve sa fiche Google par son nom. Réservé au laveur connecté et plafonné : chaque recherche est
// facturée par Google.
const LIMITE = 20
const FENETRE_MS = 10 * 60_000

export async function GET(req: NextRequest) {
  const r = await requireWasher()
  if (!r.ok) return r.response
  const { supabase, washerId } = r.ctx

  const q = (req.nextUrl.searchParams.get('q') ?? '').trim()
  if (q && (q.length < RECHERCHE_MIN || q.length > RECHERCHE_MAX)) return NextResponse.json({ fiches: [] })

  cleanupRateLimit()
  const verdict = rateLimit(`fiche-google:${washerId}`, LIMITE, FENETRE_MS)
  if (!verdict.ok) {
    return NextResponse.json(
      { error: 'Trop de recherches en peu de temps. Réessayez dans quelques minutes.' },
      { status: 429, headers: { 'Retry-After': String(verdict.retryAfter) } },
    )
  }

  const { data: washer, error } = await supabase.from('washers').select('name, phone').eq('id', washerId).single()
  if (error || !washer) return NextResponse.json({ error: 'Profil introuvable' }, { status: 404 })

  const fiches = q ? await chercherFiches(q, washer.phone) : await proposerFiches(washer.name ?? '', washer.phone)
  if (!fiches) return NextResponse.json({ error: 'Google ne répond pas pour le moment. Réessayez dans un instant.' }, { status: 502 })
  return NextResponse.json({ fiches })
}
