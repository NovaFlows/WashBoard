'use client'

import { LIEN_BOUTON_BUREAU } from '@/components/dashboard/typographieV2'
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Check, ChevronLeft } from 'lucide-react'
import { BOUTON as BOUTON_FEUILLE, Feuille, corps, corpsFort, police, titre } from '@/components/dashboard/FeuilleV2'
import { Pastille } from '@/components/dashboard/LaveursAgenda'
import RetourV2 from '@/components/dashboard/RetourV2'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import { useLocale, useT } from '@/components/i18n/I18nProvider'
import { MOT_DE_PASSE_MIN } from '@/lib/membresRegles'
import { PALETTE_LAVEURS, couleursDesLaveurs } from '@/lib/couleursLaveurs'

// « Mes laveurs » (offre Business) : le manager crée le compte de chacun de ses laveurs et leur donne
// l'identifiant technique généré par WashBoard + le mot de passe qu'il a choisi. Tranche 1 : création,
// désactivation, nouveau mot de passe, suppression. Les écritures passent par /api/equipe/membres.

type Membre = { id: string; name: string; login: string; active: boolean; couleur?: string | null; rdvAVenir?: number; prochainRdvId?: string | null; googleRelie?: boolean }
/** Un rendez-vous à venir encore attribué à un laveur (liste de la fenêtre de confirmation). */
type RdvAttribue = { id: string; scheduled_at: string; client: string; prestation: string | null }

const CHAMP = 'h-11 w-full rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-3 text-[14px] text-[color:var(--v2-color-encre)]'
const BOUTON = 'h-11 rounded-[var(--v2-radius-bouton)] px-4 text-[14px] font-semibold'

export default function EquipeLaveursV2() {
  const t = useT()
  const grandEcran = useGrandEcran()
  const loc = useLocale()
  const [membres, setMembres] = useState<Membre[]>([])
  // Laveur qu'on s'apprête à désactiver ou supprimer alors qu'il a des rendez-vous à venir : la fenêtre les liste.
  const [fenetre, setFenetre] = useState<{ membre: Membre; type: 'desactivation' | 'suppression'; rdv: RdvAttribue[] | null } | null>(null)
  const couleurs = useMemo(() => couleursDesLaveurs(membres), [membres])
  const [pret, setPret] = useState(true)
  const [charge, setCharge] = useState(false)
  const [nom, setNom] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)
  // Action en cours sur un laveur, affichée sous sa fiche : plus de boîte de dialogue du navigateur.
  const [action, setAction] = useState<{ id: string; type: 'mot_de_passe' | 'suppression' } | null>(null)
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

  function ouvrir(id: string, type: 'mot_de_passe' | 'suppression') {
    setErreur(null); setNouveauMdp(''); setAction({ id, type })
  }

  // Désactiver ou supprimer un laveur qui a des rendez-vous à venir : une fenêtre les liste d'abord.
  async function demander(m: Membre, type: 'desactivation' | 'suppression') {
    setErreur(null); setAction(null)
    setFenetre({ membre: m, type, rdv: null })
    try {
      const r = await fetch(`/api/equipe/membres/${m.id}/rdv`)
      const j = r.ok ? await r.json() : null
      setFenetre(f => (f && f.membre.id === m.id ? { ...f, rdv: (j?.rdv ?? []) as RdvAttribue[] } : f))
    } catch {
      setFenetre(f => (f && f.membre.id === m.id ? { ...f, rdv: [] } : f))
    }
  }

  async function confirmerFenetre() {
    if (!fenetre) return
    const { membre, type } = fenetre
    setFenetre(null)
    if (type === 'desactivation') await modifier(membre.id, { actif: false })
    else await supprimer(membre)
  }

  const quand = (iso: string) => new Date(iso).toLocaleString(loc, {
    timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  })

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
    <div className={grandEcran ? `pb-10 text-[color:var(--v2-color-encre)] ${police}` : 'mx-auto w-full max-w-xl px-4 pb-24 pt-4'}>
      <div className={grandEcran ? 'flex items-center gap-1' : undefined}>
      {grandEcran ? (
        <RetourV2 href="/dashboard/parametres/profil" label={t('Mon profil')} ariaLabel={t('Mon profil')} />
      ) : (
      <Link href="/dashboard/parametres/profil" className={`mb-3 inline-flex items-center gap-1 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>
        <ChevronLeft size={16} aria-hidden /> {t('Mon profil')}
      </Link>
      )}
      <div className="min-w-0">
      <h1 className={`text-[24px] ${titre} ${grandEcran ? 'leading-none' : ''}`}>{t('Mes laveurs')}</h1>
      <p className={`mt-1 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
        {t('Créez un compte pour chacun de vos laveurs. Ils se connectent avec l’identifiant généré par WashBoard et le mot de passe que vous choisissez, puis voient leur propre agenda.')}
      </p>
      </div>
      </div>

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

      <div className={grandEcran ? 'mt-4 grid grid-cols-2 items-stretch gap-4' : undefined}>
      <form onSubmit={ajouter} className={grandEcran ? 'space-y-3 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-5' : 'mt-6 space-y-3'}>
        <h2 className={`text-[16px] ${titre}`}>{t('Ajouter un laveur')}</h2>
        <input className={CHAMP} value={nom} onChange={e => setNom(e.target.value)} placeholder={t('Prénom et nom')} maxLength={60} required autoComplete="off" />
        <input className={CHAMP} value={motDePasse} onChange={e => setMotDePasse(e.target.value)} placeholder={t('Mot de passe ({min} caractères minimum)', { min: MOT_DE_PASSE_MIN })} minLength={MOT_DE_PASSE_MIN} maxLength={72} required autoComplete="new-password" />
        {erreur && <p className="text-[13px] text-[color:var(--v2-color-rouge)]" role="alert">{erreur}</p>}
        <button type="submit" disabled={enCours || !pret} className={`${BOUTON} w-full disabled:opacity-50`} style={{ background: 'var(--v2-color-accent)', color: 'var(--v2-color-sur-accent)' }}>
          {t('Créer le compte')}
        </button>
      </form>

      {/* Ordinateur : le formulaire et les laveurs partagent la même grille, sans colonne vide. */}
      <div className={grandEcran ? 'contents' : 'min-w-0'}>
      <h2 className={grandEcran ? 'sr-only' : `mt-8 text-[16px] ${titre}`}>{t('Vos laveurs')}</h2>
      {charge && membres.length === 0 && (
        <p className={`mt-2 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Aucun laveur pour le moment.')}</p>
      )}
      <ul className={grandEcran ? 'contents' : 'mt-3 space-y-3'}>
        {membres.map(m => (
          <li key={m.id} className={`rounded-xl border border-[color:var(--v2-filet)] p-4 ${grandEcran ? 'bg-[color:var(--v2-color-surface)]' : ''}`}>
            <p className="flex items-center gap-2 font-semibold">
              <Pastille couleur={couleurs.get(m.id) ?? PALETTE_LAVEURS[0]} taille={12} />
              <span>{m.name}{!m.active && <span className="ml-2 text-[12px] font-normal text-[color:var(--v2-color-gris)]">· {t('désactivé')}</span>}</span>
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
            <div className="mt-3">
              <p className={`text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Couleur dans l’agenda')}</p>
              <div className="mt-1.5 flex flex-wrap gap-2" role="radiogroup" aria-label={t('Couleur dans l’agenda')}>
                {PALETTE_LAVEURS.map((c, i) => {
                  const choisie = couleurs.get(m.id) === c
                  return (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={choisie}
                      aria-label={`${t('Couleur')} ${i + 1}`}
                      onClick={() => void modifier(m.id, { couleur: c })}
                      className="flex h-8 w-8 items-center justify-center rounded-full transition-transform active:scale-90 motion-reduce:transition-none"
                      style={{ background: c, boxShadow: choisie ? `0 0 0 2px var(--v2-color-surface), 0 0 0 4px ${c}` : undefined }}
                    >
                      {choisie && <Check size={15} strokeWidth={3} aria-hidden style={{ color: '#fff' }} />}
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-4 text-[13px] min-[880px]:gap-2">
              <button type="button" className={`underline ${LIEN_BOUTON_BUREAU}`} onClick={() => (m.active && (m.rdvAVenir ?? 0) > 0 ? void demander(m, 'desactivation') : modifier(m.id, { actif: !m.active }))}>{m.active ? t('Désactiver') : t('Réactiver')}</button>
              <button type="button" className={`underline ${LIEN_BOUTON_BUREAU}`} onClick={() => ouvrir(m.id, 'mot_de_passe')}>{t('Nouveau mot de passe')}</button>
              <button type="button" className={`text-[color:var(--v2-color-rouge)] underline ${LIEN_BOUTON_BUREAU}`} onClick={() => ((m.rdvAVenir ?? 0) > 0 ? void demander(m, 'suppression') : ouvrir(m.id, 'suppression'))}>{t('Supprimer')}</button>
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
      </div>

      {fenetre && (
        <Feuille
          titre={fenetre.type === 'suppression' ? t('Supprimer {nom} ?', { nom: fenetre.membre.name }) : t('Désactiver {nom} ?', { nom: fenetre.membre.name })}
          onClose={() => setFenetre(null)}
          pied={
            <div className="flex gap-2">
              <button
                type="button"
                disabled={fenetre.rdv === null}
                className={`${BOUTON_FEUILLE} flex-1 disabled:opacity-50`}
                style={fenetre.type === 'suppression' ? { background: 'var(--v2-color-rouge)', color: '#fff' } : { background: 'var(--v2-color-encre)', color: 'var(--v2-color-surface)' }}
                onClick={() => void confirmerFenetre()}
              >
                {fenetre.type === 'suppression' ? t('Oui, supprimer') : t('Oui, désactiver')}
              </button>
              <button type="button" className={`${BOUTON_FEUILLE} border border-[color:var(--v2-filet-fort)]`} onClick={() => setFenetre(null)}>{t('Annuler')}</button>
            </div>
          }
        >
          <p className={`text-[14px] leading-snug ${corps}`}>
            {fenetre.type === 'suppression'
              ? t('Son compte sera supprimé et il ne pourra plus se connecter. Ses rendez-vous à venir passeront en « Non attribué » : pensez à les confier à un autre laveur.')
              : t('Désactivé, il n’aura plus accès à son agenda. Ses rendez-vous à venir lui restent attribués : pensez à les confier à un autre laveur.')}
          </p>
          <h3 className={`mt-4 text-[13px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>{t('Rendez-vous à venir de {nom}', { nom: fenetre.membre.name })}</h3>
          {fenetre.rdv === null ? (
            <p className={`mt-2 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Chargement…')}</p>
          ) : fenetre.rdv.length === 0 ? (
            <p className={`mt-2 text-[13.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Aucun rendez-vous à venir.')}</p>
          ) : (
            <ul className="mt-2 divide-y divide-[color:var(--v2-filet)] rounded-[var(--v2-radius-carte)] border border-[color:var(--v2-filet)]">
              {fenetre.rdv.map(r => (
                <li key={r.id}>
                  <Link href={`/dashboard/calendrier?rdv=${r.id}`} className="flex min-h-12 flex-col justify-center px-3.5 py-2">
                    <span className={`text-[13.5px] ${corpsFort} capitalize`}>{quand(r.scheduled_at)}</span>
                    <span className={`truncate text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{r.client}{r.prestation ? ` · ${r.prestation}` : ''}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Feuille>
      )}
    </div>
  )
}
