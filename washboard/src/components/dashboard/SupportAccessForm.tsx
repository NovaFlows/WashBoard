'use client'

import { useState } from 'react'
import { useT } from '@/components/i18n/I18nProvider'
import { trans } from '@/lib/i18n/trans'

// Demande d'accès de l'équipe support au compte d'un laveur : le serveur
// vérifie qu'il a bien ouvert l'accès, et renvoie un lien de connexion.
//
// Le lien n'est pas suivi automatiquement : il s'affiche, et c'est un clic
// délibéré qui ouvre la session. Entrer dans le compte de quelqu'un ne doit
// jamais être le simple effet de bord d'un formulaire soumis.
//
// Utilisé par `AccesRapide` (bouton dans chaque conversation de la boîte de
// l'équipe) et par la fiche laveur : même route, mêmes verrous côté serveur
// (`/api/support/access`), même avertissement.

type Acces = { url: string; washerName: string }

/** Demande au serveur un lien de connexion sur le compte du laveur. Aucun contrôle
 *  d'accès ici : c'est la route qui vérifie l'équipe et l'autorisation du laveur. */
export function useDemandeAcces() {
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [resultat, setResultat] = useState<Acces | null>(null)

  async function demander(slug: string) {
    setOccupe(true)
    setErreur(null)
    setResultat(null)
    try {
      const res = await fetch('/api/support/access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: slug.trim() }),
      })
      const json = await res.json()
      if (!res.ok) { setErreur(json.error ?? 'Accès impossible.'); return }
      setResultat(json)
    } catch {
      setErreur('Accès impossible. Vérifiez votre connexion.')
    } finally {
      setOccupe(false)
    }
  }

  return { occupe, erreur, resultat, demander }
}

export function ResultatAcces({ erreur, resultat }: { erreur: string | null; resultat: Acces | null }) {
  const t = useT()
  return (
    <>
      {erreur && (
        <div className="mt-4 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60">
          <p className="text-sm text-amber-800 dark:text-amber-400">{erreur}</p>
        </div>
      )}

      {resultat && (
        <div className="mt-4 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60">
          <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-400 mb-1">{t('{washerName} a bien ouvert l’accès', { washerName: resultat.washerName })}</p>
          <ul className="text-xs text-emerald-700/90 dark:text-emerald-500/90 mb-3 space-y-1">
            <li>
              <strong>{t('À usage unique et valable peu de temps')}</strong> {t(': ouvrez-le maintenant. Demander un nouvel accès annule celui-ci.')}
            </li>
            <li>{trans(t, 'Ouvrez-le en {e0} : sinon vous perdez votre propre session et devrez vous reconnecter.', { e0: <strong>{t('navigation privée')}</strong> })}</li>
          </ul>
          <a
            href={resultat.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors"
          >
            {t('Ouvrir son compte')}
          </a>
        </div>
      )}
    </>
  )
}
