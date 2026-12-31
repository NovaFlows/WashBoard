'use client'

import { useId } from 'react'
import { Webhook } from 'lucide-react'
import type { OutilId } from '@/lib/mesOutils'
import { TRACES, TRACE_MUSE } from './traces'

// Le logo d'un outil, dans une case aux coins arrondis comme une icône d'application. Décoratif : le nom est toujours écrit à côté.

const BLANC = '#ffffff'
const FILET = 'inset 0 0 0 1px rgba(0,0,0,.09)'
const TRACE: Partial<Record<OutilId | 'whatsapp', { trace: keyof typeof TRACES; fond: string; encre: string }>> = {
  pixel: { trace: 'meta', fond: '#0467DF', encre: BLANC },
  instagram: { trace: 'instagram', fond: 'linear-gradient(45deg, #FEDA75, #FA7E1E 25%, #D62976 55%, #962FBF 80%, #4F5BD5)', encre: BLANC },
  tiktok: { trace: 'tiktok', fond: '#000000', encre: BLANC },
  facebook: { trace: 'facebook', fond: '#0866FF', encre: BLANC },
  google: { trace: 'google', fond: BLANC, encre: '#4285F4' },
  'google-agenda': { trace: 'google-agenda', fond: BLANC, encre: '#4285F4' },
  whatsapp: { trace: 'whatsapp', fond: '#25D366', encre: BLANC },
  claude: { trace: 'claude', fond: '#D97757', encre: BLANC },
  chatgpt: { trace: 'chatgpt', fond: '#000000', encre: BLANC },
  make: { trace: 'make', fond: '#6D00CC', encre: BLANC },
  zapier: { trace: 'zapier', fond: BLANC, encre: '#FF4F00' },
}

export default function LogoOutil({ id, taille = 44 }: { id: OutilId | 'whatsapp'; taille?: number }) {
  const cadre = { width: taille, height: taille, borderRadius: taille * 0.27 }
  const classe = 'flex shrink-0 items-center justify-center overflow-hidden'
  const degrade = useId()
  if (id === 'muse') return <span aria-hidden className={classe} style={{ ...cadre, background: BLANC, boxShadow: FILET }}>
    <svg width={taille * 0.72} height={taille * 0.72} viewBox="0 0 100 100">
      <defs><linearGradient id={degrade} x1="1" y1="1" x2="0" y2="0"><stop stopColor="#0082FB" /><stop offset=".7" stopColor="#0064E0" /><stop offset="1" stopColor="#0040DC" /></linearGradient></defs>
      <path d={TRACE_MUSE} fill={`url(#${degrade})`} />
    </svg>
  </span>
  const t = TRACE[id]
  if (t) return <span aria-hidden className={classe} style={{ ...cadre, background: t.fond, boxShadow: t.fond === BLANC ? FILET : undefined }}>
    <svg width={taille * 0.56} height={taille * 0.56} viewBox="0 0 24 24" fill={t.encre}><path d={TRACES[t.trace]} /></svg>
  </span>
  return <span aria-hidden className={classe} style={{ ...cadre, background: 'var(--v2-filet)' }}><Webhook size={taille * 0.5} strokeWidth={1.8} /></span>
}
