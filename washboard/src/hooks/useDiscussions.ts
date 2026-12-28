'use client'

import { useEffect, useRef, useState } from 'react'
import type { ReponseEquipe } from '@/lib/ia/discussion'
import type { UsageEquipe } from '@/lib/ia/usage'
import { garderFils, lireFils, toursDuFil, type Fils, type MsgFil } from '@/lib/ia/fil'

/** Les conversations avec « Mon équipe ». On peut changer de collègue pendant qu'un autre écrit : sa réponse arrive dans son fil. */
export function useDiscussions(slug: string, usageInitial: UsageEquipe) {
  const [usage, setUsage] = useState(usageInitial)
  const [fils, setFils] = useState<Fils>({})
  const [ecrit, setEcrit] = useState<Record<string, boolean>>({})
  const [erreurs, setErreurs] = useState<Record<string, string | null>>({})
  const actuels = useRef<Fils>({})
  // eslint-disable-next-line react-hooks/set-state-in-effect -- le stockage du navigateur n'existe qu'une fois la page affichée
  useEffect(() => { actuels.current = lireFils(slug, window.localStorage); setFils(actuels.current) }, [slug])

  function poser(id: string, fil: MsgFil[]) {
    actuels.current = { ...actuels.current, [id]: fil }
    setFils(actuels.current)
    garderFils(slug, actuels.current, window.localStorage)
  }
  const fil = (id: string) => actuels.current[id] ?? []

  async function demander(id: string, actions?: MsgFil['actions']) {
    setEcrit(x => ({ ...x, [id]: true })); setErreurs(x => ({ ...x, [id]: null }))
    let r: ReponseEquipe | null = null, erreur = 'Pas de connexion. Réessayez.'
    try {
      const res = await fetch('/api/ia/discuter', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agent: id, tours: toursDuFil(fil(id)), ...(actions ? { actions: actions.map(a => ({ outil: a.outil, args: a.args })) } : {}) }),
      })
      const j = await res.json().catch(() => null)
      if (typeof j?.usage?.pourcent === 'number') setUsage(j.usage)
      if (res.ok && typeof j?.texte === 'string') r = j as ReponseEquipe
      // Limite du jour atteinte : la jauge le dit déjà.
      else if (j?.usage?.pourcent >= 100) erreur = ''
      else erreur = j?.error ?? 'Je n’ai pas réussi à répondre. Réessayez.'
    } catch { /* message « pas de connexion » */ }
    setEcrit(x => ({ ...x, [id]: false }))
    if (!r) {
      // Réponse perdue après « Valider » : le changement a pu être fait. On ne repropose jamais le bouton.
      if (actions) {
        poser(id, [...fil(id).map(m => (m.etat === 'envoi' ? { ...m, etat: 'validee' as const } : m)), { de: 'note', texte: 'La réponse s’est perdue : vérifie l’état réel avant de proposer à nouveau ce changement.' }])
        erreur = 'La réponse s’est perdue. Vérifiez si le changement est fait avant de le redemander.'
      }
      setErreurs(x => ({ ...x, [id]: erreur }))
      return
    }
    const suite: MsgFil[] = fil(id).map(m => (m.etat === 'envoi' ? { ...m, etat: 'validee' as const, faites: r.faites } : m))
    if (r.note) suite.push({ de: 'note', texte: r.note })
    if (r.texte || r.actions.length) suite.push({ de: 'collegue', texte: r.texte, ...(r.actions.length ? { actions: r.actions, etat: 'attente' as const } : {}) })
    poser(id, suite)
  }

  return {
    fils, ecrit, erreurs, usage,
    envoyer(id: string, texte: string) {
      poser(id, [...fil(id).map(m => (m.etat === 'attente' ? { ...m, etat: 'remplacee' as const } : m)), { de: 'moi', texte }])
      void demander(id)
    },
    /** Après une erreur : le dernier message du laveur est déjà dans le fil. */
    reessayer: (id: string) => void demander(id),
    valider(id: string) {
      const actions = fil(id).find(m => m.etat === 'attente')?.actions
      if (!actions) return
      poser(id, fil(id).map(m => (m.etat === 'attente' ? { ...m, etat: 'envoi' as const } : m)))
      void demander(id, actions)
    },
    refuser: (id: string) => poser(id, fil(id).map(m => (m.etat === 'attente' ? { ...m, etat: 'refusee' as const } : m))),
    effacer(id: string) { poser(id, []); setErreurs(x => ({ ...x, [id]: null })) },
  }
}
export type Discussions = ReturnType<typeof useDiscussions>
