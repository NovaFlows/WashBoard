import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { jetonValide } from '@/lib/fidelite'
import { manifesteCarte } from '@/lib/carteFideliteAcces'

// Le manifeste de la carte d'un client : c'est lui qui permet de l'ajouter à l'écran d'accueil comme une
// petite application qui s'ouvre sur SA carte (lib/carteFideliteAcces.ts). Public, comme la page : le jeton
// de l'adresse tient lieu d'accès, et rien de personnel n'y figure (seulement le nom et la couleur du laveur).
export async function GET(_req: Request, { params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params
  if (!jetonValide(jeton)) return new NextResponse('Not found', { status: 404 })
  const admin = createAdminClient()
  const { data: carte } = await admin.from('fidelite_cartes').select('washer_id').eq('jeton', jeton).maybeSingle()
  if (!carte) return new NextResponse('Not found', { status: 404 })
  const { data: laveur } = await admin.from('washers').select('name, brand_color, account_status').eq('id', carte.washer_id).maybeSingle()
  if (!laveur || laveur.account_status !== 'active') return new NextResponse('Not found', { status: 404 })
  return NextResponse.json(manifesteCarte(jeton, String(laveur.name), laveur.brand_color), {
    headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'public, max-age=3600' },
  })
}
