'use client'

import { useState, type ReactNode } from 'react'
import { useT } from '@/components/i18n/I18nProvider'

// Les rubriques fermées restent dans le HTML (attribut hidden) : lisibles par les moteurs, comme le JSON-LD.
export default function FaqRubriques({ rubriques }: { rubriques: { id: string; titre: string; questions: ReactNode }[] }) {
  const t = useT()
  const [choisie, setChoisie] = useState(rubriques[0].id)
  return (
    <>
      <div className="faq-rubriques" role="group" aria-label={t('Choisir un sujet')}>
        {rubriques.map(r => (
          <button key={r.id} type="button" aria-pressed={choisie === r.id} onClick={() => setChoisie(r.id)}>{r.titre}</button>
        ))}
      </div>
      {rubriques.map(r => <div key={r.id} className="faq" hidden={choisie !== r.id}>{r.questions}</div>)}
    </>
  )
}
