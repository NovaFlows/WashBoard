'use client'

import { useState } from 'react'
import { BOUTON, CHAMP, ETIQUETTE, Feuille, PRESSION } from '@/components/dashboard/FeuilleV2'
import { CarteListe, Ligne } from '@/components/dashboard/ListeV2'
import { useT } from '@/components/i18n/I18nProvider'

// Passage entre le vrai compte et sa copie d'essai, sans repasser par la page de connexion (lib/espaceTest, /api/espace-test).

/** `null` : c'est fait, la page se recharge. Sinon, la phrase d'erreur (français, à traduire). */
async function basculer(motDePasse?: string): Promise<string | null> {
  try {
    const r = await fetch('/api/espace-test', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ motDePasse }),
    })
    if (!r.ok) return ((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? 'Une erreur est survenue.'
  } catch {
    return 'Connexion impossible. Vérifie ta connexion internet et réessaie.'
  }
  // Rien de l'autre compte ne doit rester à l'écran : mémoire de l'onglet vidée, page entièrement relue.
  try { sessionStorage.clear() } catch { /* stockage refusé : rien à vider */ }
  window.location.assign('/dashboard')
  return null
}

/** Ligne du menu « Plus » du vrai compte. */
export function LigneEspaceTest() {
  const t = useT()
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  async function ouvrir() {
    if (enCours) return
    setEnCours(true)
    setErreur(null)
    const e = await basculer()
    if (e) { setErreur(e); setEnCours(false) }
  }
  return (
    <div>
      <CarteListe>
        <Ligne label={t('Mon espace de test')} sousLabel={enCours ? t('Ouverture…') : t('Clients inventés')} onClick={ouvrir} />
      </CarteListe>
      {erreur && <p role="alert" className="mt-2 px-1.5 text-[13px]" style={{ color: 'var(--v2-color-rouge)' }}>{t(erreur)}</p>}
    </div>
  )
}

/** Retour sur le vrai compte : un seul champ, son mot de passe. */
export function FeuilleRetourCompte({ onClose }: { onClose: () => void }) {
  const t = useT()
  const [motDePasse, setMotDePasse] = useState('')
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  async function soumettre(e: React.FormEvent) {
    e.preventDefault()
    if (enCours || !motDePasse) return
    setEnCours(true)
    setErreur(null)
    const probleme = await basculer(motDePasse)
    if (probleme) { setErreur(probleme); setEnCours(false) }
  }
  return (
    <Feuille
      titre={t('Revenir à mon compte')}
      onClose={onClose}
      pied={
        <button type="submit" form="retour-compte" disabled={enCours || !motDePasse} className={`${BOUTON} w-full text-[color:var(--v2-color-sur-accent)]`} style={{ ...PRESSION, background: 'var(--v2-color-accent)' }}>
          {enCours ? t('Ouverture…') : t('Revenir à mon compte')}
        </button>
      }
    >
      <form id="retour-compte" onSubmit={soumettre} noValidate>
        <label htmlFor="retour-compte-mdp" className={ETIQUETTE}>{t('Mot de passe de votre compte habituel')}</label>
        <input
          id="retour-compte-mdp" type="password" autoComplete="current-password" className={CHAMP}
          value={motDePasse} onChange={e => { setMotDePasse(e.target.value); setErreur(null) }}
          aria-invalid={!!erreur} aria-describedby={erreur ? 'retour-compte-erreur' : undefined}
        />
        {erreur && <p id="retour-compte-erreur" role="alert" className="mt-2 text-[13px]" style={{ color: 'var(--v2-color-rouge)' }}>{t(erreur)}</p>}
      </form>
    </Feuille>
  )
}
