import { createAdminClient } from '@/lib/supabase/admin'
import { uuidValide } from '@/lib/uuid'
import { jetonContratValide } from '@/lib/bookingToken'
import { requireWasher } from '@/lib/requireWasher'
import { withErrorHandling } from '@/lib/apiError'
import { chargerContrat } from '@/lib/contratsServeur'
import { nomFichierContrat, rendreContratPdf } from '@/lib/contratsEnvois'

/** Le PDF du contrat : pour le client (lien signé) ou pour le laveur connecté à qui il appartient. */
export const GET = withErrorHandling('contrats.pdf', async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params
  const introuvable = () => new Response('Not found', { status: 404 })
  if (!uuidValide(id)) return introuvable()
  let washerId: string | null = null
  if (!jetonContratValide(id, new URL(req.url).searchParams.get('j'))) {
    const auth = await requireWasher()
    if (!auth.ok) return introuvable()
    washerId = auth.ctx.washerId
  }
  const ctx = await chargerContrat(createAdminClient(), id)
  // Saisi par le laveur : la feuille signée est ailleurs, il n'y a rien à télécharger ici.
  if (!ctx || ctx.contrat.papier?.importe || (washerId && ctx.contrat.washer_id !== washerId)) return introuvable()
  return new Response(new Uint8Array(await rendreContratPdf(ctx.contrat, ctx.fuseau)), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${nomFichierContrat(ctx.contrat)}"`,
      'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive',
    },
  })
})
