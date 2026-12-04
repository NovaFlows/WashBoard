'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

// Preuves anti-robots jointes à une demande de réservation (voir lib/antiRobot.ts) :
// l'heure d'ouverture signée, demandée au montage, et le jeton Cloudflare Turnstile, obtenu
// sans action du client dans la plupart des cas. Le widget n'est chargé qu'à l'étape des
// coordonnées, là où `zone` est affichée.

const CLE_SITE = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ''
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
const ATTENTE_MAX_MS = 30_000

type Turnstile = {
  render(el: HTMLElement, options: Record<string, unknown>): string
  reset(id: string): void
  remove(id: string): void
}
declare global { interface Window { turnstile?: Turnstile } }

let chargement: Promise<Turnstile | null> | null = null
function chargerTurnstile(): Promise<Turnstile | null> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  chargement ??= new Promise(resolve => {
    const script = document.createElement('script')
    script.src = SCRIPT
    script.async = true
    script.onload = () => resolve(window.turnstile ?? null)
    script.onerror = () => { chargement = null; resolve(null) }
    document.head.appendChild(script)
  })
  return chargement
}

export type PreuvesHumain = { preuve_ouverture?: string; preuve_humain?: string }

export function useVerificationRobot(): {
  zone: ReactNode
  preuves: () => Promise<PreuvesHumain>
  apresEnvoi: () => void
} {
  const ouverture = useRef<string | null>(null)
  const jeton = useRef<string | null>(null)
  const enAttente = useRef<((j: string | null) => void)[]>([])
  const widget = useRef<string | null>(null)
  const [conteneur, setConteneur] = useState<HTMLDivElement | null>(null)
  const elementZone = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let annule = false
    const demander = (essai: number) => {
      fetch('/api/anti-robot/ouverture', { cache: 'no-store' })
        .then(r => r.json())
        .then((j: { jeton?: unknown }) => { if (!annule && typeof j?.jeton === 'string') ouverture.current = j.jeton })
        .catch(() => { if (!annule && essai < 2) setTimeout(() => demander(essai + 1), 2_000) })
    }
    demander(0)
    return () => { annule = true }
  }, [])

  useEffect(() => {
    if (!CLE_SITE || !conteneur) return
    let demonte = false
    chargerTurnstile().then(turnstile => {
      if (!turnstile || demonte) return
      widget.current = turnstile.render(conteneur, {
        sitekey: CLE_SITE,
        appearance: 'interaction-only',
        'refresh-expired': 'auto',
        callback: (j: string) => {
          jeton.current = j
          enAttente.current.splice(0).forEach(resoudre => resoudre(j))
        },
        'expired-callback': () => { jeton.current = null },
        // Échec (horloge de l'appareil fausse, navigateur refusé…) : on ne fait pas patienter le
        // client, le serveur répondra par le message « Rechargez la page ».
        'error-callback': () => {
          jeton.current = null
          enAttente.current.splice(0).forEach(resoudre => resoudre(null))
        },
      })
    })
    return () => {
      demonte = true
      if (widget.current) window.turnstile?.remove(widget.current)
      widget.current = null
      jeton.current = null
    }
  }, [conteneur])

  const preuves = useCallback(async (): Promise<PreuvesHumain> => {
    const resultat: PreuvesHumain = {}
    if (ouverture.current) resultat.preuve_ouverture = ouverture.current
    if (CLE_SITE) {
      const j = jeton.current ?? await new Promise<string | null>(resoudre => {
        // Cloudflare demande peut-être de cocher sa case : on l'amène sous les yeux du client.
        elementZone.current?.scrollIntoView({ block: 'center' })
        enAttente.current.push(resoudre)
        setTimeout(() => resoudre(null), ATTENTE_MAX_MS)
      })
      if (j) resultat.preuve_humain = j
    }
    return resultat
  }, [])

  // Un jeton Turnstile ne sert qu'une fois : après chaque envoi, on en redemande un.
  const apresEnvoi = useCallback(() => {
    jeton.current = null
    if (widget.current) window.turnstile?.reset(widget.current)
  }, [])

  const zone = CLE_SITE ? <div data-verification-robot ref={el => { elementZone.current = el; setConteneur(el) }} /> : null
  return { zone, preuves, apresEnvoi }
}
