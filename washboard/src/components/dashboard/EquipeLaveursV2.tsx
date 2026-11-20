'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { corps, corpsFort, titre } from '@/components/dashboard/FeuilleV2'
import { useT } from '@/components/i18n/I18nProvider'
import { MOT_DE_PASSE_MIN } from '@/lib/membresRegles'

// « Mes laveurs » (offre Business) : le manager crée le compte de chacun de ses laveurs et leur donne
// l'identifiant technique généré par WashBoard + le mot de passe qu'il a choisi. Tranche 1 : création,
// désactivation, nouveau mot de passe, suppression. Les écritures passent par /api/equipe/membres.

type Membre = { id: string; name: string; login: string; active: boolean; rdvAVenir?: number; prochainRdvId?: string | null; googleRelie?: boolean }

const CHAMP = 'h-11 w-full rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-3 text-[14px] text-[color:var(--v2-color-encre)]'
const BOUTON = 'h-11 rounded-[var(--v2-radius-bouton)] px-4 text-[14px] font-semibold'

export default function EquipeLaveursV2() {
  const t = useT()
  const [membres, setMembres] = useState<Membre[]>([])
  const [pret, setPret] = useState(true)
  const [charge, setCharge] = useState(false)
  const [nom, setNom] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)
  // Action en cours sur un laveur, affichée sous sa fiche : plus de boîte de dialogue du navigateur.
  const [action, setAction] = useState<{ id: string; type: 'mot_de_passe' | 'suppression' | 'desactivation' } | null>(null)
  const [nouveauMdp, setNouveauMdp] = useState('')
  const [cree, setCree] = useState<{ nom: string; login: string; motDePasse: string } | null>(null)

  const recharger = useCallback(async () => {
    try {
      const r = await fetch('/api/equipe/membres')
      const j = await r.json()
      setMembres(j.membres ?? [])
      setPret(j.pret !== false)
    } catch {
      setErreur(t('Chargement impossible, réessayez.'))
    } finally {
      setCharge(true)
    }
  }, [t])

  // Premier chargement : promesse enchaînée plutôt que `recharger()`, pour ne pas appeler setState de façon synchrone dans l'effet.
  useEffect(() => {
    let actif = true
    fetch('/api/equipe/membres')
      .then(r => r.json())
      .then(j => { if (actif) { setMembres(j.membres ?? []); setPret(j.pret !== false); setCharge(true) } })
      .catch(() => { if (actif) { setErreur(t('Chargement impossible, réessayez.')); setCharge(true) } })
    return () => { actif = false }
  }, [t])

  async function ajouter(e: React.FormEvent) {
    e.preventDefault()
    setErreur(null)
    setEnCours(true)
    try {
      const r = await fetch('/api/equipe/membres', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nom, motDePasse }),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) { setErreur(typeof j.error === 'string' ? t(j.error) : t('Création impossible, réessayez.')); return }
      setCree({ nom: j.membre.name, login: j.membre.login, motDePasse })
      setNom(''); setMotDePasse('')
      await recharger()
    } finally { setEnCours(false) }
  }

  async function modifier(id: string, corpsRequete: Record<string, unknown>) {
    setErreur(null)
    const r = await fetch(`/api/equipe/membres/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpsRequete),
    })
    if (!r.ok) { const j = await r.json().catch(() => ({})); setErreur(typeof j.error === 'string' ? t(j.error) : t('Action impossible, réessayez.')) }
    await recharger()
  }

  function ouvrir(id: string, type: 'mot_de_passe' | 'suppression' | 'desactivation') {
    setErreur(null); setNouveauMdp(''); setAction({ id, type })
  }

  async function validerMotDePasse(e: React.FormEvent, m: Membre) {
    e.preventDefault()
    if (nouveauMdp.length < MOT_DE_PASSE_MIN) {
      setErreur(t('Le mot de passe doit faire au moins 8 caractères.'))
      return
    }
    await modifier(m.id, { motDePasse: nouveauMdp })
    setAction(null); setNouveauMdp('')
  }

  async function supprimer(m: Membre) {
    setErreur(null)
    const r = await fetch(`/api/equipe/membres/${m.id}`, { method: 'DELETE' })
    if (!r.ok) setErreur(t('Suppression impossible, réessayez.'))
    setAction(null)
    await recharger()
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-24 pt-4">
      <Link href="/dashboard/parametres/profil" className={`mb-3 inline-flex items-center gap-1 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>
        <ChevronLeft size={16} aria-hidden /> {t('Mon profil')}
      </Link>
      <h1 className={`text-[24px] ${titre}`}>{t('Mes laveurs')}</h1>
      <p className={`mt-1 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
        {t('Créez un compte pour chacun de vos laveurs. Ils se connectent avec l’identifiant généré par WashBoard et le mot de passe que vous choisissez, puis voient leur propre agenda.')}
      </p>

      {!pret && (
        <p className="mt-4 rounded-xl border border-[color:var(--v2-filet-fort)] p-4 text-[13.5px]">
          {t('La gestion d’équipe n’est pas encore activée sur WashBoard. Réessayez plus tard.')}
        </p>
      )}

      {cree && (
        <div className="mt-5 rounded-xl border border-[color:var(--v2-color-vert)] p-4 text-[14px]" role="status">
          <p className="font-semibold">{t('Compte créé pour {nom}', { nom: cree.nom })}</p>
          <p className="mt-2">{t('Identifiant')} : <span className="select-all font-mono">{cree.login}</span></p>
          <p>{t('Mot de passe')} : <span className="select-all font-mono">{cree.motDePasse}</span></p>
          <p className={`mt-2 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
            {t('Notez-les et transmettez-les à votre laveur : le mot de passe ne sera plus affiché.')}
          </p>
          <button type="button" className="mt-2 text-[13px] underline" onClick={() => setCree(null)}>{t('Fermer')}</button>
        </div>
      )}

      <form onSubmit={ajouter} className="mt-6 space-y-3">
        <h2 className={`text-[16px] ${titre}`}>{t('Ajouter un laveur')}</h2>
        <input className={CHAMP} value={nom} onChange={e => setNom(e.target.value)} placeholder={t('Prénom et nom')} maxLength={60} required autoComplete="off" />
        <input className={CHAMP} value={motDePasse} onChange={e => setMotDePasse(e.target.value)} placeholder={t('Mot de passe ({min} caractères minimum)', { min: MOT_DE_PASSE_MIN })} minLength={MOT_DE_PASSE_MIN} maxLength={72} required autoComplete="new-password" />
        {erreur && <p className="text-[13px] text-[color:var(--v2-color-rouge)]" role="alert">{erreur}</p>}
        <button type="submit" disabled={enCours || !pret} className={`${BOUTON} w-full disabled:opacity-50`} style={{ background: 'var(--v2-color-accent)', color: 'var(--v2-color-sur-accent)' }}>
          {t('Créer le compte')}
        </button>
      </form>

      <h2 className={`mt-8 text-[16px] ${titre}`}>{t('Vos laveurs')}</h2>
      {charge && membres.length === 0 && (
        <p className={`mt-2 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Aucun laveur pour le moment.')}</p>
      )}
      <ul className="mt-3 space-y-3">
        {membres.map(m => (
          <li key={m.id} className="rounded-xl border border-[color:var(--v2-filet)] p-4">
            <p className="font-semibold">
              {m.name}{!m.active && <span className="ml-2 text-[12px] font-normal text-[color:var(--v2-color-gris)]">· {t('désactivé')}</span>}
            </p>
            <p className="mt-0.5 select-all font-mono text-[12.5px] text-[color:var(--v2-color-gris)]">{m.login}</p>
            <p className={`mt-1 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
              {m.googleRelie ? t('Google Agenda connecté') : t('Google Agenda non connecté')}
            </p>
            {!m.active && (m.rdvAVenir ?? 0) > 0 && (
              <div className="mt-2 rounded-lg px-3 py-2 text-[13px] leading-snug" style={{ background: 'color-mix(in srgb, var(--v2-color-ambre) 12%, transparent)' }} role="status">
                <p className={corpsFort}>
                  {m.rdvAVenir === 1
                    ? t('1 rendez-vous à venir lui est encore attribué')
                    : t('{n} rendez-vous à venir lui sont encore attribués', { n: m.rdvAVenir })}
                </p>
                <p className={`mt-0.5 ${corps} text-[color:var(--v2-color-gris)]`}>
                  {t('Il n’a plus accès à son agenda : réattribuez-les à un autre laveur.')}
                </p>
                <Link
                  href={`/dashboard/calendrier?${m.prochainRdvId ? `rdv=${m.prochainRdvId}&` : ''}laveur=${m.id}`}
                  className={`mt-1 inline-block underline ${corpsFort}`}
                >
                  {t('Voir ses rendez-vous dans l’agenda')}
                </Link>
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-4 text-[13px]">
              <button type="button" className="underline" onClick={() => (m.active && (m.rdvAVenir ?? 0) > 0 ? ouvrir(m.id, 'desactivation') : modifier(m.id, { actif: !m.active }))}>{m.active ? t('Désactiver') : t('Réactiver')}</button>
              <button type="button" className="underline" onClick={() => ouvrir(m.id, 'mot_de_passe')}>{t('Nouveau mot de passe')}</button>
              <button type="button" className="text-[color:var(--v2-color-rouge)] underline" onClick={() => ouvrir(m.id, 'suppression')}>{t('Supprimer')}</button>
            </div>
            {action?.id === m.id && action.type === 'mot_de_passe' && (
              <form onSubmit={e => void validerMotDePasse(e, m)} className="mt-3 space-y-2">
                <label className={`block text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`} htmlFor={`mdp-${m.id}`}>
                  {t('Nouveau mot de passe pour {nom} ({min} caractères minimum)', { nom: m.name, min: MOT_DE_PASSE_MIN })}
                </label>
                <input id={`mdp-${m.id}`} className={CHAMP} value={nouveauMdp} onChange={e => setNouveauMdp(e.target.value)} minLength={MOT_DE_PASSE_MIN} maxLength={72} required autoFocus autoComplete="new-password" />
                <div className="flex gap-2">
                  <button type="submit" className={`${BOUTON} flex-1`} style={{ background: 'var(--v2-color-accent)', color: 'var(--v2-color-sur-accent)' }}>{t('Enregistrer')}</button>
                  <button type="button" className={`${BOUTON} border border-[color:var(--v2-filet-fort)]`} onClick={() => setAction(null)}>{t('Annuler')}</button>
                </div>
              </form>
            )}
            {action?.id === m.id && action.type === 'desactivation' && (
              <div className="mt-3 space-y-2 rounded-lg px-3 py-3" style={{ background: 'color-mix(in srgb, var(--v2-color-ambre) 12%, transparent)' }} role="alertdialog">
                <p className={`text-[13.5px] leading-snug ${corpsFort}`}>
                  {m.rdvAVenir === 1
                    ? t('Attention : ce laveur a encore 1 rendez-vous prévu dans l’agenda.')
                    : t('Attention : ce laveur a encore {n} rendez-vous prévus dans l’agenda.', { n: m.rdvAVenir })}
                </p>
                <p className={`text-[13px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
                  {t('Désactivé, il n’aura plus accès à son agenda. Pensez à réattribuer ses rendez-vous. Voulez-vous vraiment le désactiver ?')}
                </p>
                <div className="flex gap-2">
                  <button type="button" className={`${BOUTON} flex-1`} style={{ background: 'var(--v2-color-encre)', color: 'var(--v2-color-surface)' }} onClick={() => { setAction(null); void modifier(m.id, { actif: false }) }}>{t('Oui, désactiver')}</button>
                  <button type="button" className={`${BOUTON} border border-[color:var(--v2-filet-fort)]`} onClick={() => setAction(null)}>{t('Annuler')}</button>
                </div>
              </div>
            )}
            {action?.id === m.id && action.type === 'suppression' && (
              <div className="mt-3 space-y-2" role="alertdialog">
                <p className="text-[13.5px]">{t('Supprimer le compte de {nom} ? Il ne pourra plus se connecter.', { nom: m.name })}</p>
                <div className="flex gap-2">
                  <button type="button" className={`${BOUTON} flex-1`} style={{ background: 'var(--v2-color-rouge)', color: '#fff' }} onClick={() => void supprimer(m)}>{t('Oui, supprimer')}</button>
                  <button type="button" className={`${BOUTON} border border-[color:var(--v2-filet-fort)]`} onClick={() => setAction(null)}>{t('Annuler')}</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
