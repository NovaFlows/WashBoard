'use client'

import { useCallback, useRef } from 'react'
import { evenementPixel } from '@/lib/metaPixel'

/** Événement « Lead » du Pixel Meta, à appeler quand les coordonnées sont validées. Envoyé une seule fois, même si le
 *  client revient les corriger. Aucune coordonnée n'est transmise. */
export function useLeadPixel(): () => void {
  const envoye = useRef(false)
  return useCallback(() => {
    if (envoye.current) return
    envoye.current = true
    evenementPixel('Lead')
  }, [])
}
