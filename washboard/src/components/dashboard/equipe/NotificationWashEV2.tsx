'use client'

import { useState } from 'react'
import { BOUTON, CHAMP, ETIQUETTE, PRESSION, corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { Constat } from '@/components/dashboard/PrestationsUiV2'
import { NOTIF_WASH_E, TEXTE_MAX, TITRE_MAX } from '@/lib/washE/notification'
import EcranEquipe, { Carte, Section } from './EcranEquipe'

// Régler la notification « Découvrez Wash-E » avant de l'envoyer à tous : on écrit, on voit l'aperçu, on se l'envoie sur AutoNett (la route n'accepte aucun autre compte).

export default function NotificationWashEV2() {
  const [titre, setTitre] = useState(NOTIF_WASH_E.titre)
  const [texte, setTexte] = useState(NOTIF_WASH_E.texte)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoye, setEnvoye] = useState<number | null>(null)

  async function envoyer() {
    if (enCours) return
    setEnCours(true)
    setErreur(null)
    setEnvoye(null)
    try {
      const res = await fetch('/api/support/wash-e/notification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ titre, texte }),
      })
      const reponse = await res.json().catch(() => ({}))
      if (res.ok) setEnvoye(reponse.appareils)
      else setErreur(reponse.error ?? 'Envoi impossible.')
    } catch {
      setErreur('Envoi impossible. Vérifiez votre connexion.')
    } finally { setEnCours(false) }
  }

  return (
    <EcranEquipe titre="Notification Wash-E" sousTitre="Essai sur AutoNett seulement" retour={{ href: '/dashboard/support', label: 'Équipe' }}>
      <div className="max-w-xl space-y-6">
        <Section titre="Aperçu">
          <Carte className="flex items-start gap-3 p-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- icône locale de l'appli, celle que montre le téléphone */}
            <img src="/icon-192.png" alt="" width={40} height={40} className="shrink-0 rounded-[10px]" />
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <p className={`text-[15px] leading-snug ${corpsFort}`}>{titre || 'Titre'}</p>
              <p className={`mt-0.5 text-[14px] leading-snug ${corps}`}>{texte || 'Texte'}</p>
            </div>
          </Carte>
        </Section>

        <div>
          <label htmlFor="notif-titre" className={ETIQUETTE}>Titre ({titre.length}/{TITRE_MAX})</label>
          <input id="notif-titre" value={titre} onChange={e => setTitre(e.target.value)} maxLength={TITRE_MAX} className={CHAMP} />
        </div>
        <div>
          <label htmlFor="notif-texte" className={ETIQUETTE}>Texte ({texte.length}/{TEXTE_MAX})</label>
          <textarea id="notif-texte" value={texte} onChange={e => setTexte(e.target.value)} maxLength={TEXTE_MAX} rows={3} className={CHAMP} style={{ height: 'auto', paddingBlock: 10 }} />
        </div>

        {erreur && <Constat ton="rouge" role="alert">{erreur}</Constat>}
        {envoye !== null && <p role="status" className={`text-[14px] leading-snug ${corps}`}>Envoyée vers {envoye} appareil{envoye > 1 ? 's' : ''} d’AutoNett. Touchez-la : Wash-E se présente, puis sa fenêtre s’ouvre.</p>}
        <button type="button" onClick={() => void envoyer()} disabled={enCours || !titre.trim() || !texte.trim()}
          className={`${BOUTON} w-full text-[color:var(--v2-color-sur-accent)]`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}>
          {enCours ? 'Envoi…' : 'Envoyer à AutoNett'}
        </button>
        <p className={`text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>Le texte modifié ici n’est pas gardé : une fois le bon trouvé, on le fixe avant l’envoi à tous.</p>
      </div>
    </EcranEquipe>
  )
}
