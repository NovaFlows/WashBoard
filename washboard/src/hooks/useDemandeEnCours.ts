'use client'

import { useCallback, useEffect, useRef } from 'react'
import { getOrCreateSessionId } from '@/lib/funnelTracking'

// Envoie au serveur le « brouillon » de réservation (nom, téléphone, e-mail + prestation et créneau visés) dès que le
// visiteur a donné de quoi le rappeler, pour que le laveur (offre Pro) le retrouve dans « Demandes non terminées »
// s'il ne réserve pas. Ne sert que si la page l'annonce au visiteur (`actif`) ; ne gêne jamais la réservation :
// aucune erreur n'est remontée, et rien n'est envoyé deux fois à l'identique.
//
// Le visiteur qui réserve ensuite voit son brouillon supprimé côté serveur (api/bookings).

const DELAI_MS = 1500

type Contexte = { service_id?: string | null; scheduled_at?: string | null; /** La ville de l'adresse saisie (jamais l'adresse entière). */ ville?: string | null; /** Son département (« 75 »), qui sert de zone. */ departement?: string | null }

export function useDemandeEnCours(washerId: string, actif: boolean, contexte: Contexte) {
  const ctx = useRef(contexte)
  useEffect(() => { ctx.current = contexte })
  const minuteur = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dernier = useRef('')

  useEffect(() => () => { if (minuteur.current) clearTimeout(minuteur.current) }, [])

  return useCallback((email: string, telephone: string, nom: string) => {
    if (!actif) return
    const chiffres = telephone.replace(/\D/g, '')
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())
    if (chiffres.length < 9 && !emailOk) return
    if (minuteur.current) clearTimeout(minuteur.current)
    minuteur.current = setTimeout(() => {
      const corps = {
        washer_id: washerId,
        session_id: getOrCreateSessionId(),
        client_name: nom.trim() || undefined,
        client_email: emailOk ? email.trim() : undefined,
        client_phone: chiffres.length >= 9 ? telephone.trim() : undefined,
        service_id: ctx.current.service_id ?? undefined,
        scheduled_at: ctx.current.scheduled_at ?? undefined,
        ville: ctx.current.ville ?? undefined,
        departement: ctx.current.departement ?? undefined,
      }
      const cle = JSON.stringify(corps)
      if (cle === dernier.current || !corps.session_id) return
      dernier.current = cle
      fetch('/api/demandes-abandonnees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: cle,
        keepalive: true,
      }).catch(() => { /* du suivi, jamais une erreur pour le visiteur */ })
    }, DELAI_MS)
  }, [washerId, actif])
}
