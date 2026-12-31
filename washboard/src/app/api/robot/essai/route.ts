import Anthropic from '@anthropic-ai/sdk'
import { NextResponse } from 'next/server'
import { withErrorHandling } from '@/lib/apiError'
import { corpsJson, requeteInvalide } from '@/lib/corpsJson'
import { devisEnLigneOuvert } from '@/lib/demandesDevis'
import { logger } from '@/lib/logger'
import { normalizePhone } from '@/lib/phone'
import { notifierLaveur } from '@/lib/push'
import { cleanupRateLimit, rateLimit } from '@/lib/rateLimit'
import { laveurDuRobot } from '@/lib/robot/acces'
import { enregistrerDemandeRobot } from '@/lib/robot/demandesServeur'
import { lireFicheRobot } from '@/lib/robot/fiche'
import { repondreAuClient } from '@/lib/robot/moteur'
import { MAX_MESSAGE, lireReprise, lireToursRobot, robotSeTait } from '@/lib/robot/regles'
import { completerQuestion, garderQuestion, lireEtatRobot } from '@/lib/robot/stockage'
import { uuidValide } from '@/lib/uuid'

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
  const conversation = typeof corps?.conversation === 'string' && uuidValide(corps.conversation) ? corps.conversation : null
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
      // Le numéro du laveur tient lieu de celui du client : il peut s'envoyer le devis et aller jusqu'au bout de l'essai.
      ...(conversation && devisEnLigneOuvert(washer.slug) ? { demanderDevis: async demande => {
        const d = await enregistrerDemandeRobot(admin, washer.id, conversation, demande, { telephone: normalizePhone(String(washer.phone ?? '')) ?? '', essai: true })
        await notifierLaveur(washer.id, {
          title: d.nouvelle ? '📷 Demande de devis' : '📷 Demande de devis complétée', body: `Essai : ${demande.nom}\n${demande.besoin.slice(0, 120)}`,
          url: `/dashboard/chiffres/documents?demande=${d.id}`, tag: `devis-${d.id}`,
        }).catch(e => logger.error('robot.devis.push_failed', { demandeId: d.id }, e))
        return d
      } } : {}),
      transmettre: async (question, remplace) => {
        if (!remplace || !await completerQuestion(admin, washer.id, remplace, question)) await garderQuestion(admin, washer.id, { question, client: null, telephone: null, essai: true })
        await notifierLaveur(washer.id, { title: '💬 Un client attend votre réponse', body: `Essai : ${question}`, url: '/dashboard/parametres/outils/robot', tag: 'robot-question' })
      },
    })
    logger.info('robot.reponse', { washerId: washer.id, essai: true, reprise: !!reprise, etapes: r.etapes, transmis: !!r.transmis, devis: !!r.devis, cout: r.cout })
    return NextResponse.json({ texte: r.texte, transmis: r.transmis, remplace: r.remplace, horsZone: r.horsZone, devis: r.devis })
  } catch (e) {
    logger.error('robot.essai_failed', { washerId: washer.id }, e)
    return NextResponse.json({ error: 'Le robot n’a pas réussi à répondre. Réessayez.' }, { status: 502 })
  }
})
