'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReponseEquipe } from '@/lib/ia/discussion'
import type { UsageEquipe } from '@/lib/ia/usage'
import { completer, fusionner, garderFils, lireFils, oublierFils, toursDuFil, type Fils, type MsgFil } from '@/lib/ia/fil'

const ROUTE = '/api/ia/discussions'
const envoyerJson = (method: string, corps: unknown) => fetch(ROUTE, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) }).then(r => r.ok, () => false)

/** Les conversations avec « Mon équipe ». On peut changer de collègue pendant qu'un autre écrit : sa réponse arrive dans son fil.
 *  `initiales` : ce que le serveur a enregistré, le même sur tous les appareils du laveur. `null` : il ne peut pas, tout reste sur l'appareil. */
export function useDiscussions(slug: string, usageInitial: UsageEquipe, initiales: Fils | null) {
  const enLigne = initiales !== null
  const [usage, setUsage] = useState(usageInitial)
  const [fils, setFils] = useState<Fils>(initiales ?? {})
  const [ecrit, setEcrit] = useState<Record<string, boolean>>({})
  const [erreurs, setErreurs] = useState<Record<string, string | null>>({})
  const actuels = useRef<Fils>(initiales ?? {})
  /** Les enregistrements partent un par un, dans l'ordre. */
  const file = useRef<Promise<unknown>>(Promise.resolve())
  /** Réponses et enregistrements en cours : relire le serveur à ce moment-là effacerait ce qui n'y est pas encore. */
  const enCours = useRef(0)
  const version = useRef(0)

  const montrer = useCallback((f: Fils) => { actuels.current = f; version.current++; setFils(f) }, [])
  const suivre = useCallback(<T,>(faire: () => Promise<T>): Promise<T> => {
    enCours.current++
    const p = file.current.then(faire).finally(() => { enCours.current-- })
    file.current = p.catch(() => {})
    return p
  }, [])
  const sauver = useCallback((agent: string, messages: MsgFil[]) => suivre(async () => {
    const ok = await envoyerJson('POST', { agent, messages })
    // Pas enregistré : l'appareil garde la discussion, et la renverra à la prochaine ouverture.
    if (!ok) garderFils(slug, actuels.current, window.localStorage)
    return ok
  }), [slug, suivre])

  useEffect(() => {
    const gardes = Object.entries(lireFils(slug, window.localStorage)).filter(([, f]) => f.length).map(([id, f]) => [id, completer(f)] as const)
    if (!gardes.length) return
    montrer(fusionner(actuels.current, Object.fromEntries(gardes)))
    if (enLigne) void Promise.all(gardes.map(([id, f]) => sauver(id, f))).then(r => { if (r.every(Boolean)) oublierFils(slug, window.localStorage) })
  }, [slug, enLigne, montrer, sauver])

  const relire = useCallback(async () => {
    if (!enLigne || enCours.current) return
    const v = version.current
    const j = await fetch(ROUTE, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null)
    if (j?.fils && v === version.current && !enCours.current) montrer(j.fils as Fils)
  }, [enLigne, montrer])
  // De retour sur cet appareil : la discussion a pu continuer sur l'autre.
  useEffect(() => {
    const retour = () => { if (document.visibilityState === 'visible') void relire() }
    document.addEventListener('visibilitychange', retour); window.addEventListener('focus', retour)
    return () => { document.removeEventListener('visibilitychange', retour); window.removeEventListener('focus', retour) }
  }, [relire])

  function poser(id: string, nouveau: MsgFil[]) {
    const avant = new Set(fil(id)), suite = completer(nouveau)
    montrer({ ...actuels.current, [id]: suite })
    if (!enLigne) { garderFils(slug, actuels.current, window.localStorage); return }
    // « envoi » ne s'enregistre pas : c'est le serveur qui note la proposition validée, au moment de la lancer.
    const changes = suite.filter(m => !avant.has(m) && m.etat !== 'envoi')
    if (changes.length) void sauver(id, changes)
  }
  const fil = (id: string) => actuels.current[id] ?? []

  async function demander(id: string, proposition?: MsgFil) {
    const actions = proposition?.actions
    setEcrit(x => ({ ...x, [id]: true })); setErreurs(x => ({ ...x, [id]: null }))
    let r: ReponseEquipe | null = null, erreur = 'Pas de connexion. Réessayez.', deja = false
    // La proposition doit être enregistrée avant d'être validée, sinon un autre appareil pourrait la valider aussi.
    if (actions) await file.current
    enCours.current++
    try {
      const res = await fetch('/api/ia/discuter', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agent: id, tours: toursDuFil(fil(id)), ...(actions ? { proposition: proposition.id, qui: proposition.qui, actions: actions.map(a => ({ outil: a.outil, args: a.args })) } : {}) }),
      })
      const j = await res.json().catch(() => null)
      if (typeof j?.usage?.pourcent === 'number') setUsage(j.usage)
      if (res.ok && typeof j?.texte === 'string') r = j as ReponseEquipe
      // Limite du jour atteinte : la jauge le dit déjà.
      else if (j?.usage?.pourcent >= 100) erreur = ''
      else { erreur = j?.error ?? 'Je n’ai pas réussi à répondre. Réessayez.'; deja = res.status === 409 }
    } catch { /* message « pas de connexion » */ }
    enCours.current--
    setEcrit(x => ({ ...x, [id]: false }))
    if (!r) {
      if (deja) {
        montrer({ ...actuels.current, [id]: fil(id).map(m => (m.etat === 'envoi' ? { ...m, etat: 'validee' as const } : m)) })
        void relire()
      } else if (actions) {
        // Réponse perdue après « Valider » : le changement a pu être fait. On ne repropose jamais le bouton.
        poser(id, [...fil(id).map(m => (m.etat === 'envoi' ? { ...m, etat: 'validee' as const } : m)), { de: 'note', texte: 'La réponse s’est perdue : vérifie l’état réel avant de proposer à nouveau ce changement.' }])
        erreur = 'La réponse s’est perdue. Vérifiez si le changement est fait avant de le redemander.'
      }
      setErreurs(x => ({ ...x, [id]: erreur }))
      return
    }
    const suite: MsgFil[] = fil(id).map(m => (m.etat === 'envoi' ? { ...m, etat: 'validee' as const, faites: r.faites } : m))
    if (r.note) suite.push({ de: 'note', texte: r.note })
    if (r.texte || r.actions.length) suite.push({ de: 'collegue', texte: r.texte, ...(r.qui ? { qui: r.qui } : {}), ...(r.actions.length ? { actions: r.actions, etat: 'attente' as const } : {}) })
    poser(id, suite)
  }

  return {
    fils, ecrit, erreurs, usage, majUsage: setUsage,
    envoyer(id: string, texte: string) {
      poser(id, [...fil(id).map(m => (m.etat === 'attente' ? { ...m, etat: 'remplacee' as const } : m)), { de: 'moi', texte }])
      void demander(id)
    },
    /** Après une erreur : le dernier message du laveur est déjà dans le fil. */
    reessayer: (id: string) => void demander(id),
    valider(id: string) {
      const proposition = fil(id).find(m => m.etat === 'attente')
      if (!proposition?.actions) return
      poser(id, fil(id).map(m => (m.etat === 'attente' ? { ...m, etat: 'envoi' as const } : m)))
      void demander(id, proposition)
    },
    refuser: (id: string) => poser(id, fil(id).map(m => (m.etat === 'attente' ? { ...m, etat: 'refusee' as const } : m))),
    effacer(id: string) {
      const avant = fil(id)
      poser(id, []); setErreurs(x => ({ ...x, [id]: null }))
      if (!enLigne) return
      void suivre(() => envoyerJson('DELETE', { agent: id })).then(ok => {
        if (ok) return
        montrer({ ...actuels.current, [id]: [...avant, ...fil(id)] })
        setErreurs(x => ({ ...x, [id]: 'La discussion n’a pas pu être effacée. Réessayez.' }))
      })
    },
  }
}
export type Discussions = ReturnType<typeof useDiscussions>
