import { ImageResponse } from 'next/og'
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { jetonValide } from '@/lib/fidelite'
import { couleurMarque, initialeIcone, texteSurFond } from '@/lib/carteFideliteAcces'

// L'icône de la carte sur l'écran d'accueil : la couleur du laveur et l'initiale de son nom. Pas son logo :
// le logo est enregistré en WebP, que le générateur d'images ne sait pas lire, et une icône cassée sur
// l'écran d'un client serait pire qu'une icône simple.
// `masque=1` : version « maskable » d'Android, la lettre reste dans la zone centrale que le système ne rogne pas.
const TAILLES = [180, 192, 512]

export async function GET(req: Request, { params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params
  if (!jetonValide(jeton)) return new NextResponse('Not found', { status: 404 })
  const url = new URL(req.url)
  const demandee = Number(url.searchParams.get('taille'))
  const taille = TAILLES.includes(demandee) ? demandee : 192
  const masque = url.searchParams.get('masque') === '1'

  const admin = createAdminClient()
  const { data: carte } = await admin.from('fidelite_cartes').select('washer_id').eq('jeton', jeton).maybeSingle()
  if (!carte) return new NextResponse('Not found', { status: 404 })
  const { data: laveur } = await admin.from('washers').select('name, brand_color').eq('id', carte.washer_id).maybeSingle()
  if (!laveur) return new NextResponse('Not found', { status: 404 })

  const fond = couleurMarque(laveur.brand_color)
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: fond, color: texteSurFond(fond), fontSize: taille * (masque ? 0.42 : 0.56), fontWeight: 800 }}>
        {initialeIcone(String(laveur.name))}
      </div>
    ),
    { width: taille, height: taille, headers: { 'Cache-Control': 'public, max-age=86400' } },
  )
}
