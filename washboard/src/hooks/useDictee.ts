'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { UsageEquipe } from '@/lib/ia/usage'
import { MAX_SECONDES } from '@/lib/ia/dictee'

const FORMATS = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus']
export const microPossible = (): boolean => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

type Etat = 'repos' | 'demande' | 'ecoute' | 'transcrit'
/** Enregistrer un message parlé et rendre son texte. Rien n'est écouté avant l'appui sur le micro, et le micro est coupé dès la fin. */
export function useDictee(onTexte: (texte: string, usage: UsageEquipe | null) => void, onUsage: (u: UsageEquipe) => void) {
  const [etat, setEtat] = useState<Etat>('repos')
  const [secondes, setSecondes] = useState(0)
  const [erreur, setErreur] = useState<string | null>(null)
  /** Transcription ratée : le message parlé reste là, pour ne pas avoir à le redire. */
  const [garde, setGarde] = useState<Blob | null>(null)
  const appareil = useRef<MediaRecorder | null>(null)
  const horloge = useRef<ReturnType<typeof setInterval> | null>(null)
  /** Change à chaque nouvel enregistrement, annulation ou départ : ce qui arrive après appartient au passé. */
  const tour = useRef(0)
  const rendre = useRef(onTexte), noter = useRef(onUsage)
  useEffect(() => { rendre.current = onTexte; noter.current = onUsage })

  const couper = useCallback(() => {
    if (horloge.current) clearInterval(horloge.current)
    horloge.current = null
    const a = appareil.current
    appareil.current = null
    if (a && a.state !== 'inactive') a.stop()
    a?.stream.getTracks().forEach(p => p.stop())
  }, [])
  const annuler = useCallback(() => { tour.current++; couper(); setEtat('repos'); setErreur(null); setGarde(null) }, [couper])
  useEffect(() => () => { tour.current++; couper() }, [couper])

  const transcrire = useCallback(async (audio: Blob) => {
    const n = ++tour.current
    setEtat('transcrit'); setErreur(null); setGarde(null)
    let texte: string | null = null, echec = 'Pas de connexion. Réessayez.', usage: UsageEquipe | null = null, reessayable = true
    try {
      const r = await fetch('/api/ia/dictee', { method: 'POST', headers: { 'Content-Type': audio.type || 'audio/mp4' }, body: audio })
      const j = await r.json().catch(() => null)
      if (typeof j?.usage?.pourcent === 'number') usage = j.usage
      if (r.ok && typeof j?.texte === 'string') texte = j.texte
      else { echec = j?.error ?? 'Je n’ai pas réussi à écouter votre message. Réessayez.'; reessayable = r.status !== 413 && !(usage && usage.pourcent >= 100) }
    } catch { /* message « pas de connexion » */ }
    if (n !== tour.current) return
    if (usage) noter.current(usage)
    setEtat('repos')
    if (texte) rendre.current(texte, usage)
    else if (texte === '') setErreur('Je n’ai rien entendu. Réessayez plus près du micro.')
    else { setErreur(echec); if (reessayable) setGarde(audio) }
  }, [])

  const commencer = useCallback(async () => {
    const n = ++tour.current
    setErreur(null); setGarde(null); setSecondes(0); setEtat('demande')
    let flux: MediaStream
    try { flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }) } catch (e) {
      if (n !== tour.current) return
      setEtat('repos')
      setErreur((e as { name?: string })?.name === 'NotFoundError' ? 'Aucun micro trouvé sur cet appareil.' : 'Le micro est bloqué. Autorisez-le pour WashBoard dans les réglages de votre appareil, puis réessayez.')
      return
    }
    if (n !== tour.current) { flux.getTracks().forEach(p => p.stop()); return }
    try {
      const mimeType = FORMATS.find(f => MediaRecorder.isTypeSupported(f))
      const a = new MediaRecorder(flux, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 32_000 })
      const morceaux: Blob[] = []
      a.ondataavailable = e => { if (e.data.size) morceaux.push(e.data) }
      a.onstop = () => {
        flux.getTracks().forEach(p => p.stop())
        if (n === tour.current) void transcrire(new Blob(morceaux, { type: a.mimeType || mimeType || 'audio/mp4' }))
      }
      appareil.current = a
      a.start()
      setEtat('ecoute')
      const debut = Date.now()
      horloge.current = setInterval(() => {
        const s = Math.floor((Date.now() - debut) / 1000)
        setSecondes(s)
        if (s >= MAX_SECONDES) couper()
      }, 250)
    } catch {
      flux.getTracks().forEach(p => p.stop())
      setEtat('repos'); setErreur('Je n’ai pas réussi à écouter votre message. Réessayez.')
    }
  }, [couper, transcrire])

  // Téléphone verrouillé ou autre appli ouverte : le micro s'arrête, et ce qui a été dit n'est pas perdu.
  useEffect(() => {
    if (etat !== 'ecoute') return
    const cache = () => { if (document.visibilityState === 'hidden') couper() }
    document.addEventListener('visibilitychange', cache)
    return () => document.removeEventListener('visibilitychange', cache)
  }, [etat, couper])

  return { etat, secondes, erreur, commencer, /** Fin du message : il part à la transcription. */ terminer: couper, annuler, reessayer: garde ? () => void transcrire(garde) : null }
}
