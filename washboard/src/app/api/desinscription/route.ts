import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { errorResponse } from '@/lib/apiError'
import { desinscriptionValide } from '@/lib/promos'

// Désinscription des promos des laveurs (lib/promos.ts). Appelée par le bouton de la page /desinscription ET par le
// bouton « Se désabonner » des messageries (en-tête List-Unsubscribe-Post, un POST sans interface). Dans les deux cas
// l'adresse et sa signature sont dans l'URL : sans signature valide, personne ne peut désinscrire une adresse qui n'est
// pas la sienne. L'inscription est GLOBALE : aucun laveur ne peut plus envoyer de promo à cette adresse.
export async function POST(req: Request) {
  const url = new URL(req.url)
  const email = (url.searchParams.get('e') ?? '').trim().toLowerCase()
  const jeton = url.searchParams.get('t')
  if (!email || email.length > 254 || !desinscriptionValide(email, jeton)) {
    return NextResponse.json({ error: 'Lien invalide' }, { status: 400 })
  }
  const { error } = await createAdminClient()
    .from('promos_desinscriptions').upsert({ email }, { onConflict: 'email', ignoreDuplicates: true })
  if (error) return errorResponse('desinscription.enregistrement', error)
  return NextResponse.json({ ok: true })
}
