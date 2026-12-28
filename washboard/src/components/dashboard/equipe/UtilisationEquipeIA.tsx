'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Chevron } from '@/components/dashboard/ListeV2'
import { corps, corpsFort, puce } from '@/components/dashboard/FeuilleV2'
import { nom as styleNom } from '@/components/dashboard/PrestationsUiV2'
import type { Periode, SuiviUsage } from '@/lib/ia/suiviUsage'
import { Initiales, Section } from './EcranEquipe'
import { LISTE, Vide } from './TableauEquipe'

// Qui parle à « Mon équipe », et combien (Alexandre, 2026-12-28). Jamais ce qui est écrit.

const PERIODES: [Periode, string, string][] = [['jour', 'Aujourd’hui', 'aujourd’hui'], ['hier', 'Hier', 'hier'], ['semaine', '7 jours', 'ces 7 derniers jours']]
const messages = (n: number) => `${n} message${n > 1 ? 's' : ''}`

export default function UtilisationEquipeIA({ usage }: { usage: SuiviUsage | null }) {
  const [periode, setPeriode] = useState<Periode>('jour')
  const lignes = usage?.[periode] ?? [], vrais = lignes.filter(l => !l.interne)
  const total = vrais.reduce((s, l) => s + l.messages, 0)
  return (
    <Section titre="Agents IA : qui les utilise">
      <div className="mb-3 flex gap-2" role="group" aria-label="Période">
        {PERIODES.map(([cle, libelle]) => <button key={cle} type="button" aria-pressed={periode === cle} onClick={() => setPeriode(cle)} className={puce(periode === cle)}>{libelle}</button>)}
      </div>
      {usage && <p className={`mb-2 px-0.5 text-[14.5px] ${corpsFort}`}>{vrais.length ? `${vrais.length} laveur${vrais.length > 1 ? 's' : ''} · ${messages(total)}` : `Aucun laveur ${PERIODES.find(p => p[0] === periode)![2]}`}</p>}
      {!usage ? <Vide>Impossible de lire l’utilisation pour le moment. Rechargez la page.</Vide> : lignes.length > 0 && (
        <ul className={LISTE}>
          {lignes.map(l => (
            <li key={l.id}>
              <Link href={`/dashboard/support/laveurs/${l.id}`} className="flex min-w-0 items-center gap-3 px-4 py-2.5 hover:bg-[color:var(--v2-filet)]/50">
                <Initiales nom={l.name} taille={34} />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-[14.5px] ${styleNom}`}>{l.name}</span>
                  <span className={`mt-0.5 block truncate text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{l.interne ? 'Compte interne · ' : ''}{l.avec.length ? l.avec.join(', ') : 'Discussion effacée'}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className={`block text-[14.5px] ${corpsFort} tabular-nums`}>{messages(l.messages)}</span>
                  <span className={`block text-[12.5px] ${corps} tabular-nums text-[color:var(--v2-color-gris)]`}>{l.pourcent} % {periode === 'semaine' ? 'au plus haut' : 'de sa limite'}</span>
                </span>
                <Chevron />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}
