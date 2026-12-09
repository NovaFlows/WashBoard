'use client'

import { useState } from 'react'
import { useT } from '@/components/i18n/I18nProvider'
import { MENTION_STOP, MODELE_RELANCE_DEFAUT, MODELE_RELANCE_MAX, messageRelance } from '@/lib/demandesAbandonnees'

// Réglage du message de relance des prospects (« Clients › Prospects »). Texte libre avec quelques mots remplacés ;
// la mention STOP est montrée en dessous, verrouillée : elle est ajoutée à chaque envoi et ne peut pas être retirée.

const police = '[font-family:var(--font-archivo)]'
const corps = `${police} [font-weight:var(--v2-type-corps-poids)] [font-stretch:var(--v2-type-corps-largeur)]`
const corpsFort = `${police} [font-weight:var(--v2-type-corps-fort-poids)] [font-stretch:var(--v2-type-corps-largeur)]`

export default function ModeleRelanceV2({ modele, nomLaveur, lien, onEnregistre }: {
  /** Texte enregistré (null = message par défaut). */
  modele: string | null
  nomLaveur: string
  lien: string
  onEnregistre: (modele: string | null) => void
}) {
  const t = useT()
  const [ouvert, setOuvert] = useState(false)
  const [texte, setTexte] = useState(modele ?? MODELE_RELANCE_DEFAUT)
  const [etat, setEtat] = useState<'repos' | 'envoi' | 'ok' | 'erreur'>('repos')
  const [erreur, setErreur] = useState('')

  const apercu = messageRelance(nomLaveur, 'Léa Roux', 'Lavage extérieur', texte, lien)

  async function enregistrer(valeur: string | null) {
    setEtat('envoi'); setErreur('')
    try {
      const r = await fetch('/api/demandes-abandonnees/message', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ modele: valeur }),
      })
      if (!r.ok) {
        const j = await r.json().catch(() => null) as { error?: string } | null
        setErreur(j?.error ? t(j.error) : t('Enregistrement impossible. Vérifiez votre connexion et réessayez.'))
        setEtat('erreur'); return
      }
      onEnregistre(valeur)
      if (valeur === null) setTexte(MODELE_RELANCE_DEFAUT)
      setEtat('ok')
    } catch {
      setErreur(t('Enregistrement impossible. Vérifiez votre connexion et réessayez.')); setEtat('erreur')
    }
  }

  return (
    <div className="mb-3">
      <button type="button" onClick={() => setOuvert(o => !o)} aria-expanded={ouvert}
        className={`text-[13px] underline underline-offset-2 ${corpsFort}`}>
        {ouvert ? t('Fermer') : t('Modifier mon message')}
      </button>
      {ouvert && (
        <div className="mt-3 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-4">
          <label htmlFor="modele-relance" className={`block text-[13px] text-[color:var(--v2-color-gris)] ${corps}`}>
            {t('Le message envoyé quand vous appuyez sur « SMS » ou « E-mail ».')}
          </label>
          <textarea id="modele-relance" value={texte} maxLength={MODELE_RELANCE_MAX} rows={4}
            onChange={e => { setTexte(e.target.value); setEtat('repos') }}
            className={`mt-2 w-full rounded-[var(--v2-radius-carte)] border border-[color:var(--v2-filet-fort)] bg-transparent p-3 text-[14px] ${corps}`} />
          <p className={`mt-2 text-[12px] text-[color:var(--v2-color-gris)] ${corps}`}>
            {t('Mots remplacés automatiquement : {prenom} (son prénom), {laveur} (votre nom), {prestation} (la prestation choisie), {lien} (votre lien de réservation).')}
          </p>
          <p className={`mt-2 rounded-[var(--v2-radius-carte)] bg-[color:var(--v2-filet)] px-3 py-2 text-[12.5px] ${corps}`}>
            {t('Ajouté automatiquement à la fin, obligatoire :')} <strong className={corpsFort}>{MENTION_STOP}</strong>
          </p>
          <p className={`mt-3 text-[12px] text-[color:var(--v2-color-gris)] ${corpsFort}`}>{t('Aperçu')}</p>
          <p className={`mt-1 whitespace-pre-line text-[13px] ${corps}`}>{apercu}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" disabled={etat === 'envoi' || !texte.trim()}
              onClick={() => enregistrer(texte.trim() === MODELE_RELANCE_DEFAUT ? null : texte.trim())}
              className={`h-9 rounded-full bg-[color:var(--v2-color-encre)] px-3.5 text-[13px] text-[color:var(--v2-color-surface)] disabled:opacity-50 ${corpsFort}`}>
              {etat === 'envoi' ? t('Enregistrement…') : t('Enregistrer')}
            </button>
            <button type="button" disabled={etat === 'envoi'} onClick={() => enregistrer(null)}
              className={`h-9 rounded-full border border-[color:var(--v2-filet)] px-3.5 text-[13px] ${corpsFort}`}>
              {t('Remettre le message par défaut')}
            </button>
            {etat === 'ok' && <span role="status" className={`text-[12.5px] text-[color:var(--v2-color-gris)] ${corps}`}>{t('Enregistré')}</span>}
          </div>
          {etat === 'erreur' && <p role="alert" className={`mt-2 text-[12.5px] text-[color:var(--v2-color-rouge)] ${corps}`}>{erreur}</p>}
        </div>
      )}
    </div>
  )
}
