'use client'

import { useEffect } from 'react'

/**
 * Jetons de réinitialisation de mot de passe déposés par Supabase dans le hash de l'URL
 * (`#access_token=...&type=recovery`), quelle que soit la page d'arrivée : on redirige vers
 * `/reset-password` en conservant le hash.
 *
 * Plus aucune session n'est posée ici depuis le hash. Un lien `type=magiclink` fabriqué par
 * n'importe qui connectait sinon sa victime à SON propre compte, sans qu'elle s'en aperçoive
 * (audit Claude Security, 2026-11-30, F19). L'accès support passe par `/auth/support`.
 */
export default function RecoveryRedirect() {
  useEffect(() => {
    if (typeof window === 'undefined') return
    const hash = window.location.hash
    if (!hash) return

    const params = new URLSearchParams(hash.replace(/^#/, ''))
    const accessToken = params.get('access_token')
    const type = params.get('type')

    if (type === 'recovery' && accessToken && !window.location.pathname.startsWith('/reset-password')) {
      window.location.replace(`/reset-password${hash}`)
    }
  }, [])

  return null
}
