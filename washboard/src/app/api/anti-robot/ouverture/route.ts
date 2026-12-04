import { NextResponse } from 'next/server'
import { jetonOuverture } from '@/lib/antiRobot'

// Heure d'ouverture du formulaire de réservation, signée (voir lib/antiRobot.ts).
// Jamais pré-calculée : l'heure serait celle du déploiement.
export const dynamic = 'force-dynamic'

export function GET() {
  return NextResponse.json({ jeton: jetonOuverture() }, { headers: { 'Cache-Control': 'no-store' } })
}
