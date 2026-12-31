import Anthropic from '@anthropic-ai/sdk'
import { NextResponse } from 'next/server'
import { withErrorHandling } from '@/lib/apiError'
import { corpsJson, requeteInvalide } from '@/lib/corpsJson'
import { logger } from '@/lib/logger'
import { notifierLaveur } from '@/lib/push'
import { cleanupRateLimit, rateLimit } from '@/lib/rateLimit'
import { laveurDuRobot } from '@/lib/robot/acces'
import { lireFicheRobot } from '@/lib/robot/fiche'
import { repondreAuClient } from '@/lib/robot/moteur'
import { MAX_MESSAGE, lireReprise, lireToursRobot, robotSeTait } from '@/lib/robot/regles'
import { completerQuestion, garderQuestion, lireEtatRobot } from '@/lib/robot/stockage'

// Le laveur joue le client et voit ce que son robot répondrait. Même moteur, même alerte sur son téléphone que pour un vrai client.
export const maxDuration = 60

export const POST = withErrorHandling('robot.essai', async (req: Request) => {
  const acces = await laveurDuRobot()
  if (!acces.ok) return acces.response
  const { admin, washer } = acces, maintenant = Date.now()
  const corps = await corpsJson(req)
  const tours = lireToursRobot(corps?.tours), dernier = tours.at(-1)
  // La réponse que le laveur vient d'écrire, à annoncer au client : seulement pour une question posée dans CETTE conversation.
  const reprise = corps?.reprise === undefined ? undefined : lireReprise(corps.reprise)
  if (reprise && !tours.some(t => t.transmis === reprise.question)) return requeteInvalide()
  if (reprise === null || (!reprise && dernier?.de !== 'client') || !dernier || dernier.texte.length > 2000 || (dernier.de === 'client' && dernier.texte.length > MAX_MESSAGE)) return requeteInvalide()
  if (robotSeTait(tours)) return NextResponse.json({ silence: true })

  const etat = await lireEtatRobot(admin, washer.id)
  if (!etat.actif) return NextResponse.json({ silence: true })

  const cle = process.env.ANTHROPIC_API_KEY
  if (!cle) return NextResponse.json({ error: 'Le robot ne peut pas répondre pour le moment. Réessayez plus tard.' }, { status: 503 })
  cleanupRateLimit()
  const limite = rateLimit(`robot-essai:${washer.id}`, 40, 10 * 60_000)
  if (!limite.ok) return NextResponse.json({ error: 'Vous avez envoyé beaucoup de messages. Réessayez dans quelques minutes.' }, { status: 429, headers: { 'Retry-After': String(limite.retryAfter) } })

  try {
    const fiche = await lireFicheRobot(admin, washer, etat.apprises, maintenant)
    const r = await repondreAuClient({
      client: new Anthropic({ apiKey: cle, timeout: 30_000, maxRetries: 1 }), admin, washer, fiche, tours, maintenant, reprise,
      transmettre: async (question, remplace) => {
        if (!remplace || !await completerQuestion(admin, washer.id, remplace, question)) await garderQuestion(admin, washer.id, { question, client: null, telephone: null, essai: true })
        await notifierLaveur(washer.id, { title: '💬 Un client attend votre réponse', body: `Essai : ${question}`, url: '/dashboard/parametres/outils/robot', tag: 'robot-question' })
      },
    })
    logger.info('robot.reponse', { washerId: washer.id, essai: true, reprise: !!reprise, etapes: r.etapes, transmis: !!r.transmis, cout: r.cout })
    return NextResponse.json({ texte: r.texte, transmis: r.transmis, remplace: r.remplace, horsZone: r.horsZone })
  } catch (e) {
    logger.error('robot.essai_failed', { washerId: washer.id }, e)
    return NextResponse.json({ error: 'Le robot n’a pas réussi à répondre. Réessayez.' }, { status: 502 })
  }
})
