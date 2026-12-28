'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { UsageEquipe } from '@/lib/ia/usage'
import { MAX_SECONDES } from '@/lib/ia/dictee'
import { assembler, suivrePauses, type Pauses } from '@/lib/ia/pauses'

const FORMATS = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus']
export const microPossible = (): boolean => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

type Etat = 'repos' | 'demande' | 'ecoute' | 'transcrit'
type Morceau = { audio: Blob; texte: string | null }
/** Tout ce qui appartient à UN message parlé. Annuler ou recommencer en crée un autre : ce qui arrive après n'a plus d'effet. */
type Prise = { flux: MediaStream | null; son: AudioContext | null; appareil: MediaRecorder | null; pauses: Pauses | null; horloge: ReturnType<typeof setInterval> | null; morceaux: Morceau[]; enCours: Promise<unknown>[]; vivante: boolean }

/** Enregistrer un message parlé et rendre son texte, qui s'écrit au fur et à mesure (`apercu`). Rien n'est écouté avant l'appui sur le micro, et le micro est coupé dès la fin. */
export function useDictee(onTexte: (texte: string, usage: UsageEquipe | null) => void, onUsage: (u: UsageEquipe) => void) {
  const [etat, setEtat] = useState<Etat>('repos')
  const [secondes, setSecondes] = useState(0)
  const [apercu, setApercu] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [reessayable, setReessayable] = useState(false)
  const prise = useRef<Prise | null>(null)
  const rendre = useRef(onTexte), noter = useRef(onUsage)
  useEffect(() => { rendre.current = onTexte; noter.current = onUsage })

  /** Coupe le micro. Le dernier morceau part tout seul (`onstop`). */
  const couper = useCallback((p: Prise | null) => {
    if (!p) return
    if (p.horloge) clearInterval(p.horloge)
    p.horloge = null
    if (p.appareil?.state === 'recording') p.appareil.stop()
    p.flux?.getTracks().forEach(x => x.stop())
    void p.son?.close().catch(() => {})
    p.son = null
  }, [])
  const jeter = useCallback(() => { const p = prise.current; prise.current = null; if (p) { p.vivante = false; couper(p) } }, [couper])
  useEffect(() => jeter, [jeter])
  const annuler = useCallback(() => { jeter(); setEtat('repos'); setErreur(null); setApercu(''); setReessayable(false) }, [jeter])

  const suite = useRef<{ usage: UsageEquipe | null; echec: string; definitif: boolean }>({ usage: null, echec: '', definitif: false })
  const transcrire = useCallback(async (p: Prise, m: Morceau) => {
    let echec = 'Pas de connexion. Réessayez.', definitif = false
    try {
      const avant = assembler(p.morceaux.slice(0, p.morceaux.indexOf(m)).map(x => x.texte)).slice(-200)
      const r = await fetch('/api/ia/dictee', { method: 'POST', headers: { 'Content-Type': m.audio.type || 'audio/mp4', ...(avant ? { 'X-Avant': encodeURIComponent(avant) } : {}) }, body: m.audio })
      const j = await r.json().catch(() => null)
      if (!p.vivante) return
      if (typeof j?.usage?.pourcent === 'number') { suite.current.usage = j.usage; noter.current(j.usage) }
      if (r.ok && typeof j?.texte === 'string') { m.texte = j.texte; setApercu(assembler(p.morceaux.map(x => x.texte))); return }
      echec = j?.error ?? 'Je n’ai pas réussi à écouter votre message. Réessayez.'
      definitif = r.status === 413 || j?.usage?.pourcent >= 100
    } catch { /* message « pas de connexion » */ }
    Object.assign(suite.current, { echec, definitif })
  }, [])

  const conclure = useCallback(async (p: Prise) => {
    await Promise.all(p.enCours)
    if (!p.vivante) return
    const texte = assembler(p.morceaux.map(m => m.texte)), manque = p.morceaux.some(m => m.texte === null)
    setEtat('repos')
    if (manque && !suite.current.definitif) { setErreur(suite.current.echec); setReessayable(true); return }
    prise.current = null; p.vivante = false; setApercu('')
    if (texte) rendre.current(texte, suite.current.usage)
    if (manque) setErreur(suite.current.echec)
    else if (!texte) setErreur('Je n’ai rien entendu. Réessayez plus près du micro.')
  }, [])
  /** Seuls les morceaux qui ont échoué repartent : le laveur n'a rien à redire. */
  const reessayer = useCallback(() => {
    const p = prise.current
    if (!p) return
    setErreur(null); setReessayable(false); setEtat('transcrit')
    p.enCours = p.morceaux.filter(m => m.texte === null).map(m => transcrire(p, m))
    void conclure(p)
  }, [conclure, transcrire])

  const commencer = useCallback(async () => {
    jeter()
    const p: Prise = { flux: null, son: null, appareil: null, pauses: null, horloge: null, morceaux: [], enCours: [], vivante: true }
    prise.current = p
    suite.current = { usage: null, echec: '', definitif: false }
    setErreur(null); setReessayable(false); setApercu(''); setSecondes(0); setEtat('demande')
    try { p.flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }) } catch (e) {
      if (!p.vivante) return
      setEtat('repos')
      setErreur((e as { name?: string })?.name === 'NotFoundError' ? 'Aucun micro trouvé sur cet appareil.' : 'Le micro est bloqué. Autorisez-le pour WashBoard dans les réglages de votre appareil, puis réessayez.')
      return
    }
    const flux = p.flux
    if (!p.vivante) { flux.getTracks().forEach(x => x.stop()); return }
    const mimeType = FORMATS.find(f => MediaRecorder.isTypeSupported(f))
    const enregistrer = () => {
      const a = new MediaRecorder(flux, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 32_000 })
      const bouts: Blob[] = []
      let parole = true
      a.ondataavailable = e => { if (e.data.size) bouts.push(e.data) }
      a.onstop = () => {
        // Un morceau sans voix n'est pas envoyé : il coûterait, et une transcription de silence invente parfois des mots.
        if (p.vivante && parole && bouts.length) {
          const m: Morceau = { audio: new Blob(bouts, { type: a.mimeType || mimeType || 'audio/mp4' }), texte: null }
          p.morceaux.push(m); p.enCours.push(transcrire(p, m))
        }
        if (p.vivante && p.appareil === a) { setEtat('transcrit'); void conclure(p) }
      }
      const arreter = a.stop.bind(a)
      a.stop = () => { parole = p.pauses?.parole() ?? true; arreter() }
      p.appareil = a
      a.start()
    }
    try {
      enregistrer()
      setEtat('ecoute')
      const debut = Date.now()
      let lire: (() => number) | null = null
      try {
        const son = new AudioContext(), oreille = son.createAnalyser(), ondes = new Float32Array(1024)
        oreille.fftSize = 1024; son.createMediaStreamSource(flux).connect(oreille); p.son = son
        void son.resume().catch(() => {})
        lire = () => { oreille.getFloatTimeDomainData(ondes); return Math.sqrt(ondes.reduce((s, x) => s + x * x, 0) / ondes.length) }
      } catch { /* Pas de mesure du son : le message part d'un seul bloc, à la fin. */ }
      p.horloge = setInterval(() => {
        const t = Date.now(), s = Math.floor((t - debut) / 1000)
        setSecondes(s)
        if (s >= MAX_SECONDES) { couper(p); return }
        if (!lire || p.son?.state !== 'running') return
        const niveau = lire()
        // Un micro muet depuis le début ne prouve pas un silence : tant que rien n'est mesuré, on ne coupe pas et on n'écarte rien.
        if (!p.pauses) { if (niveau > 0) p.pauses = suivrePauses(t); return }
        if (!p.pauses.mesurer(niveau, t)) return
        // L'ancien d'abord : un iPhone n'enregistre pas deux fois en même temps. Si le suivant ne démarre pas, l'ancien conclut le message.
        p.appareil!.stop()
        try { enregistrer(); p.pauses.recommencer(t) } catch { couper(p) }
      }, 60)
    } catch {
      jeter(); setEtat('repos'); setErreur('Je n’ai pas réussi à écouter votre message. Réessayez.')
    }
  }, [conclure, couper, jeter, transcrire])
  const terminer = useCallback(() => couper(prise.current), [couper])

  // Téléphone verrouillé ou autre appli ouverte : le micro s'arrête, et ce qui a été dit n'est pas perdu.
  useEffect(() => {
    if (etat !== 'ecoute') return
    const cache = () => { if (document.visibilityState === 'hidden') terminer() }
    document.addEventListener('visibilitychange', cache)
    return () => document.removeEventListener('visibilitychange', cache)
  }, [etat, terminer])

  return { etat, secondes, apercu, erreur, commencer, /** Fin du message : la fin part à la transcription, puis tout est envoyé. */ terminer, annuler, reessayer: reessayable ? reessayer : null }
}
