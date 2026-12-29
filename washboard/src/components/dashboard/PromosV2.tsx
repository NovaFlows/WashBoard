'use client'

import { LIEN_BOUTON_BUREAU } from '@/components/dashboard/typographieV2'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import RetourV2 from '@/components/dashboard/RetourV2'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import { useT, useLocale } from '@/components/i18n/I18nProvider'
import { MOIS_INACTIFS_CHOIX, PROMO_MESSAGE_MAX, PROMO_SUJET_MAX, type AudiencePromo } from '@/lib/promosLimites'
import { libelleCode, normaliserCode } from '@/lib/codesPromo'
import { police, corps, corpsFort, titre } from '@/components/dashboard/typographieV2'

// « Promos » (offre Pro) : le laveur écrit une offre et l'envoie par e-mail à ses clients (lib/promos.ts). Le nom du
// laveur, la mention « Publicité » et le lien de désinscription sont ajoutés par WashBoard à chaque message.

const SAISIE = `w-full rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] px-3.5 py-3 text-[15px] ${corps}`

export type PromoHistorique = { id: string; sujet: string; envoyes: number; date: string }
export type CodeLigne = { id: string; code: string; type_remise: 'pourcentage' | 'montant'; valeur: number; fin: string; actif: boolean }

type Client = { email: string; nom: string }
type Apercu = { destinataires: number; liste: Client[]; possibles: number; envoyesCeMois: number; plafondMois: number }

async function appeler(corpsJson: Record<string, unknown>): Promise<{ ok: boolean; donnees: Record<string, unknown> }> {
  try {
    const r = await fetch('/api/promos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpsJson) })
    const donnees = await r.json().catch(() => ({}))
    return { ok: r.ok, donnees }
  } catch {
    return { ok: false, donnees: { error: 'Connexion impossible. Vérifiez votre connexion internet et réessayez.' } }
  }
}

export default function PromosV2({ historique, codes: codesInitiaux, promotionEnCours, fuseau }: { historique: PromoHistorique[]; codes: CodeLigne[]; promotionEnCours: string | null; fuseau: string }) {
  const t = useT()
  const grandEcran = useGrandEcran()
  const loc = useLocale()
  const router = useRouter()
  const [sujet, setSujet] = useState('')
  const [message, setMessage] = useState('')
  const [audience, setAudience] = useState<AudiencePromo>('tous')
  const [mois, setMois] = useState<number>(6)
  const [apercu, setApercu] = useState<Apercu | null>(null)
  const [confirmer, setConfirmer] = useState(false)
  const [occupe, setOccupe] = useState<'test' | 'envoi' | null>(null)
  const [info, setInfo] = useState<{ type: 'ok' | 'erreur'; texte: string } | null>(null)
  const [envois, setEnvois] = useState(historique)
  // Codes promo : la liste, le code glissé dans le message, et le formulaire de création.
  const [codes, setCodes] = useState(codesInitiaux)
  const [codeId, setCodeId] = useState('')
  const [nouveau, setNouveau] = useState({ code: '', type: 'pourcentage' as 'pourcentage' | 'montant', valeur: '10', fin: '' })
  const [erreurCode, setErreurCode] = useState<string | null>(null)
  const [creation, setCreation] = useState(false)
  // Clients que le laveur a décochés, et clients déjà servis par le bouton « Envoyer » de leur ligne.
  const [decoches, setDecoches] = useState<Set<string>>(new Set())
  const [servis, setServis] = useState<Set<string>>(new Set())
  const [enCours, setEnCours] = useState<string | null>(null)
  const numero = useRef(0)

  // Combien de clients recevraient la promo : relu quand l'audience change.
  const lireApercu = useCallback(async () => {
    const mon = ++numero.current
    const r = await appeler({ action: 'apercu', audience, moisInactifs: audience === 'inactifs' ? mois : undefined })
    if (mon === numero.current && r.ok) { setApercu(r.donnees as unknown as Apercu); setDecoches(new Set()) }
  }, [audience, mois])
  useEffect(() => { void lireApercu() }, [lireApercu])

  const pret = sujet.trim().length > 0 && message.trim().length > 0
  // Ceux qui recevront l'envoi groupé : la liste, moins les décochés et ceux déjà servis un à un.
  const aServir = (apercu?.liste ?? []).filter(c => !decoches.has(c.email) && !servis.has(c.email))
  const n = aServir.length
  const trop = !!apercu && n > apercu.possibles

  async function envoyerTest() {
    setInfo(null); setOccupe('test')
    const r = await appeler({ action: 'test', sujet, message, audience, codeId: codeId || undefined })
    setOccupe(null)
    setInfo(r.ok
      ? { type: 'ok', texte: t('Test envoyé à {email}. Vérifiez votre boîte de réception.', { email: String(r.donnees.envoyeA ?? '') }) }
      : { type: 'erreur', texte: String(r.donnees.error ?? t('Impossible d’envoyer le test.')) })
  }

  async function envoyer() {
    setInfo(null); setOccupe('envoi'); setConfirmer(false)
    const r = await appeler({ action: 'envoyer', sujet, message, audience, moisInactifs: audience === 'inactifs' ? mois : undefined, emails: aServir.map(c => c.email), codeId: codeId || undefined })
    setOccupe(null)
    if (!r.ok) { setInfo({ type: 'erreur', texte: String(r.donnees.error ?? t('L’envoi a échoué.')) }); return }
    const envoyes = Number(r.donnees.envoyes ?? 0)
    const echecs = Number(r.donnees.echecs ?? 0)
    setInfo({ type: 'ok', texte: echecs > 0 ? t('{envoyes} e-mails envoyés, {echecs} en échec.', { envoyes, echecs }) : t('Promo envoyée à {envoyes} clients.', { envoyes }) })
    setEnvois(prev => [{ id: `local-${Date.now()}`, sujet: sujet.trim(), envoyes, date: new Date().toISOString() }, ...prev])
    setSujet(''); setMessage(''); setServis(new Set())
    void lireApercu()
    router.refresh()
  }

  // Un seul client, tout de suite, depuis sa ligne : part du serveur comme l'envoi groupé, rien ne s'ouvre sur le téléphone.
  async function envoyerA(c: Client) {
    setInfo(null); setEnCours(c.email)
    const r = await appeler({ action: 'envoyer', sujet, message, audience, moisInactifs: audience === 'inactifs' ? mois : undefined, emails: [c.email], codeId: codeId || undefined })
    setEnCours(null)
    if (!r.ok || Number(r.donnees.envoyes ?? 0) < 1) { setInfo({ type: 'erreur', texte: String(r.donnees.error ?? t('L’envoi a échoué.')) }); return }
    setServis(prev => new Set(prev).add(c.email))
    setEnvois(prev => [{ id: `local-${Date.now()}-${c.email}`, sujet: sujet.trim(), envoyes: 1, date: new Date().toISOString() }, ...prev])
    setApercu(prev => prev ? { ...prev, envoyesCeMois: prev.envoyesCeMois + 1, possibles: Math.max(0, prev.possibles - 1) } : prev)
  }

  function basculer(email: string) {
    setDecoches(prev => { const suite = new Set(prev); if (suite.has(email)) suite.delete(email); else suite.add(email); return suite })
  }

  const [maintenantMs] = useState(() => Date.now())
  const codesEnCours = codes.filter(c => c.actif && Date.parse(c.fin) > maintenantMs)
  const codeChoisi = codes.find(c => c.id === codeId) ?? null

  async function creerCode() {
    setErreurCode(null)
    const valeur = Number(nouveau.valeur.replace(',', '.'))
    if (!nouveau.fin) { setErreurCode(t('Choisissez la date de fin du code.')); return }
    setCreation(true)
    try {
      // Valable jusqu'à la fin de la journée choisie (heure de l'appareil).
      const fin = new Date(`${nouveau.fin}T23:59:59`).toISOString()
      const r = await fetch('/api/codes-promo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: nouveau.code, type_remise: nouveau.type, valeur, fin }) })
      const json = await r.json().catch(() => ({}))
      if (!r.ok) { setErreurCode(String(json.error ?? t('Impossible de créer ce code.'))); return }
      setCodes(prev => [json.code as CodeLigne, ...prev])
      setNouveau({ code: '', type: 'pourcentage', valeur: '10', fin: '' })
      router.refresh()
    } catch {
      setErreurCode(t('Impossible de créer ce code.'))
    } finally {
      setCreation(false)
    }
  }

  async function basculerCode(c: CodeLigne) {
    setErreurCode(null)
    const r = await fetch(`/api/codes-promo/${c.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ actif: !c.actif }) })
    if (!r.ok) { setErreurCode(t('Impossible de modifier ce code.')); return }
    setCodes(prev => prev.map(x => x.id === c.id ? { ...x, actif: !c.actif } : x))
    if (c.actif && codeId === c.id) setCodeId('')
    router.refresh()
  }

  const quand = (iso: string) => new Date(iso).toLocaleDateString(loc, { day: 'numeric', month: 'short', year: 'numeric', timeZone: fuseau })
  const pilule = (actif: boolean) => `h-9 rounded-full px-3.5 text-[13px] ${corpsFort} ${actif ? 'bg-[color:var(--v2-color-encre)] text-[color:var(--v2-color-surface)]' : 'border border-[color:var(--v2-filet)] text-[color:var(--v2-color-gris)]'}`

  const note = (
      <p className={`mt-4 text-[12px] leading-relaxed ${corps} text-[color:var(--v2-color-gris)]`}>
        {t('Un client qui se désinscrit ne reçoit plus aucune promo, de vous comme des autres laveurs WashBoard. Les clients que vous avez marqués « Ne plus contacter » sont exclus, ainsi que ceux sans réservation depuis plus de 3 ans. Les confirmations et rappels de rendez-vous ne sont pas concernés.')}
      </p>
  )

  return (
    <div className={`${grandEcran ? '' : 'max-w-3xl mx-auto -mx-3 sm:-mx-4 -mt-6 px-3 sm:px-4 pt-3'} pb-8 bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] ${police}`}>
      <div className="flex items-center gap-1 pb-3">
        <RetourV2 href="/dashboard/clients" label={t('Clients')} ariaLabel={t('Retour à Clients')} />
        <div className="min-w-0">
          <h1 className={`text-[21px] leading-none ${titre}`}>{t('Offres à mes clients')}</h1>
          <p className={`mt-1.5 text-[13px] leading-relaxed ${corps} text-[color:var(--v2-color-gris)]`}>{t('Envoyez une offre par e-mail à vos clients : une remise, une période creuse, une nouvelle prestation. Votre nom, la mention « Publicité » et un lien de désinscription sont ajoutés automatiquement.')}</p>
        </div>
      </div>

      {/* Deux écrans voisins qu'un laveur confond : celui-ci s'adresse à SES CLIENTS ; « Promotions » à tout le monde. */}
      <p className={`mb-4 rounded-[var(--v2-radius-carte)] bg-[color:var(--v2-color-surface)] px-3.5 py-2.5 text-[13px] leading-relaxed ${corps} text-[color:var(--v2-color-gris)]`}>
        {t('Cet écran sert à écrire à vos clients. Pour baisser vos prix pour tout le monde sur votre page de réservation, c’est ici :')}{' '}
        <Link href="/dashboard/parametres/promotions" className={`underline ${corpsFort} text-[color:var(--v2-color-encre)] min-[880px]:ml-2 ${LIEN_BOUTON_BUREAU}`}>{t('Promotions')}</Link>
      </p>

      <div className={grandEcran ? 'grid grid-cols-2 items-start gap-5' : undefined}>
      <section className="space-y-3 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-4">
        <label className="block">
          <span className={`mb-1.5 block text-[13px] ${corpsFort}`}>{t('Objet')}</span>
          <input value={sujet} onChange={e => setSujet(e.target.value)} maxLength={PROMO_SUJET_MAX} placeholder={t('-20 % sur le lavage complet jusqu’à dimanche')} className={SAISIE} />
        </label>
        <label className="block">
          <span className={`mb-1.5 block text-[13px] ${corpsFort}`}>{t('Message')}</span>
          <textarea value={message} onChange={e => setMessage(e.target.value)} maxLength={PROMO_MESSAGE_MAX} rows={7}
            placeholder={t('Bonjour {prenom}, ce mois-ci je vous offre -20 % sur le lavage complet. Réservez en quelques clics, je viens chez vous.')} className={`${SAISIE} resize-y`} />
          <span className={`mt-1 block text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('{prenom} est remplacé par le prénom du client.')} · {message.length}/{PROMO_MESSAGE_MAX}</span>
        </label>

        {codesEnCours.length > 0 && (
          <label className="block">
            <span className={`mb-1.5 block text-[13px] ${corpsFort}`}>{t('Code promo à inclure')}</span>
            <select value={codeId} onChange={e => setCodeId(e.target.value)} className={SAISIE}>
              <option value="">{t('Aucun')}</option>
              {codesEnCours.map(c => <option key={c.id} value={c.id}>{c.code} · {libelleCode(c)}</option>)}
            </select>
            {codeChoisi && <span className={`mt-1 block text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Une ligne « Code promo : {code} » sera ajoutée à la fin du message. Placez {code} dans votre texte pour l’y mettre vous-même.', { code: codeChoisi.code })}</span>}
            {codeChoisi && promotionEnCours && <span className={`mt-1 block text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('La promotion « {nom} » est en cours : vos clients auront la plus avantageuse des deux, jamais les deux.', { nom: promotionEnCours })}</span>}
          </label>
        )}

        <div>
          <span className={`mb-1.5 block text-[13px] ${corpsFort}`}>{t('À qui ?')}</span>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={pilule(audience === 'tous')} onClick={() => setAudience('tous')}>{t('Tous mes clients')}</button>
            <button type="button" className={pilule(audience === 'inactifs')} onClick={() => setAudience('inactifs')}>{t('Ceux qui ne sont pas revenus')}</button>
            {audience === 'inactifs' && (
              <select value={mois} onChange={e => setMois(Number(e.target.value))} aria-label={t('Depuis combien de mois')} className={`h-9 rounded-full border border-[color:var(--v2-filet)] bg-transparent px-3 text-[13px] ${corpsFort}`}>
                {MOIS_INACTIFS_CHOIX.map(m => <option key={m} value={m}>{t('depuis {mois} mois', { mois: m })}</option>)}
              </select>
            )}
          </div>
          <p className={`mt-2 text-[13px] ${corps} ${trop ? 'text-[color:var(--v2-color-rouge)]' : 'text-[color:var(--v2-color-gris)]'}`}>
            {apercu === null ? t('Calcul du nombre de clients…')
              : n === 0 ? t('Aucun client à contacter avec ce choix.')
              : trop ? t('{n} clients : c’est plus que ce que vous pouvez envoyer maintenant ({possibles}). Choisissez « Ceux qui ne sont pas revenus ».', { n, possibles: apercu.possibles })
              : t('{n} clients recevront cette promo. Déjà envoyés ce mois-ci : {envoyes} sur {plafond}.', { n, envoyes: apercu.envoyesCeMois, plafond: apercu.plafondMois })}
          </p>
        </div>

        {apercu && apercu.liste.length > 0 && (
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className={`text-[13px] ${corpsFort}`}>{t('Vos clients')}</span>
              <button type="button" className={`text-[12px] ${corps} text-[color:var(--v2-color-gris)] underline ${LIEN_BOUTON_BUREAU}`}
                onClick={() => setDecoches(decoches.size === 0 ? new Set(apercu.liste.map(c => c.email)) : new Set())}>
                {decoches.size === 0 ? t('Tout décocher') : t('Tout cocher')}
              </button>
            </div>
            <ul className="max-h-72 divide-y divide-[color:var(--v2-filet)] overflow-y-auto rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet)]">
              {apercu.liste.map(c => {
                const servi = servis.has(c.email)
                return (
                  <li key={c.email} className="flex items-center gap-3 px-3 py-2">
                    <input type="checkbox" checked={!servi && !decoches.has(c.email)} disabled={servi} onChange={() => basculer(c.email)} aria-label={t('Inclure {nom}', { nom: c.nom })} className="h-4 w-4 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className={`truncate text-[14px] ${corpsFort}`}>{c.nom}</p>
                      <p className={`truncate text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{c.email}</p>
                    </div>
                    {servi ? (
                      <span className={`shrink-0 text-[12px] ${corpsFort} text-[color:var(--v2-color-vert)]`}>{t('Envoyé')}</span>
                    ) : (
                      <button type="button" disabled={!pret || occupe !== null || enCours !== null || (apercu.possibles < 1)} onClick={() => envoyerA(c)}
                        className={`h-8 min-[880px]:h-10 min-[880px]:px-4 min-[880px]:text-[13px] shrink-0 rounded-full border border-[color:var(--v2-filet)] px-3 text-[12px] ${corpsFort} disabled:opacity-40`}>
                        {enCours === c.email ? t('Envoi…') : t('Envoyer')}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
            <p className={`mt-1.5 text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Décochez ceux à qui vous ne voulez pas écrire, ou appuyez sur « Envoyer » à côté d’un client pour ne lui écrire qu’à lui.')}</p>
          </div>
        )}

        {info && <p role={info.type === 'erreur' ? 'alert' : 'status'} className={`text-[13px] ${corpsFort} ${info.type === 'erreur' ? 'text-[color:var(--v2-color-rouge)]' : 'text-[color:var(--v2-color-vert)]'}`}>{info.texte}</p>}

        {confirmer ? (
          <div className="rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-color-rouge)] p-3.5">
            <p className={`text-[14px] ${corpsFort}`}>{t('Envoyer cette promo à {n} clients ?', { n })}</p>
            <p className={`mt-1 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('L’envoi est définitif. Vous êtes responsable du contenu de votre offre.')}</p>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={envoyer} className={`h-10 rounded-full bg-[color:var(--v2-color-accent)] px-4 text-[14px] ${corpsFort} text-white`}>{t('Oui, envoyer')}</button>
              <button type="button" onClick={() => setConfirmer(false)} className={`h-10 rounded-full border border-[color:var(--v2-filet)] px-4 text-[14px] ${corpsFort}`}>{t('Annuler')}</button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!pret || occupe !== null} onClick={envoyerTest} className={`h-11 rounded-full border border-[color:var(--v2-filet)] px-4 text-[14px] ${corpsFort} disabled:opacity-40`}>
              {occupe === 'test' ? t('Envoi du test…') : t('M’envoyer un test')}
            </button>
            <button type="button" disabled={!pret || occupe !== null || n === 0 || trop} onClick={() => setConfirmer(true)} className={`h-11 rounded-full bg-[color:var(--v2-color-accent)] px-5 text-[14px] ${corpsFort} text-white disabled:opacity-40`}>
              {occupe === 'envoi' ? t('Envoi en cours…') : n > 0 ? t('Envoyer aux {n} clients cochés', { n }) : t('Envoyer la promo')}
            </button>
          </div>
        )}
      </section>

      <div className={grandEcran ? 'min-w-0 [&>section:first-child]:mt-0' : undefined}>
      <section className="mt-5">
        <h2 className={`mb-1 text-[15px] ${corpsFort}`}>{t('Mes codes promo')}</h2>
        <p className={`mb-2 text-[12px] leading-relaxed ${corps} text-[color:var(--v2-color-gris)]`}>{t('Un code comme ETE10 donne une remise sur la page de réservation, une seule fois par numéro de téléphone. Si une promotion est en cours, c’est la plus avantageuse qui s’applique.')}</p>
        {codes.length > 0 && (
          <ul className="mb-3 divide-y divide-[color:var(--v2-filet)] rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)]">
            {codes.map(c => {
              const expire = Date.parse(c.fin) <= maintenantMs
              return (
                <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className={`truncate text-[14px] ${corpsFort}`}>{c.code} · {libelleCode(c)}</p>
                    <p className={`text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{expire ? t('Expiré le {date}', { date: quand(c.fin) }) : c.actif ? t('Jusqu’au {date}', { date: quand(c.fin) }) : t('Arrêté')}</p>
                  </div>
                  {!expire && (
                    <button type="button" onClick={() => basculerCode(c)} className={`h-8 min-[880px]:h-10 min-[880px]:px-4 min-[880px]:text-[13px] shrink-0 rounded-full border border-[color:var(--v2-filet)] px-3 text-[12px] ${corpsFort}`}>{c.actif ? t('Arrêter') : t('Remettre en route')}</button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        <div className="space-y-2.5 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-4">
          <span className={`block text-[13px] ${corpsFort}`}>{t('Nouveau code')}</span>
          <input value={nouveau.code} onChange={e => setNouveau({ ...nouveau, code: normaliserCode(e.target.value) })} placeholder="ETE10" maxLength={30} aria-label={t('Code')} className={`${SAISIE} uppercase`} />
          <div className="flex gap-2">
            <input value={nouveau.valeur} onChange={e => setNouveau({ ...nouveau, valeur: e.target.value })} inputMode="decimal" aria-label={t('Remise')} className={`${SAISIE} w-24`} />
            <select value={nouveau.type} onChange={e => setNouveau({ ...nouveau, type: e.target.value as 'pourcentage' | 'montant' })} aria-label={t('Type de remise')} className={`${SAISIE} w-28`}>
              <option value="pourcentage">%</option>
              <option value="montant">€</option>
            </select>
            <input type="date" value={nouveau.fin} onChange={e => setNouveau({ ...nouveau, fin: e.target.value })} aria-label={t('Valable jusqu’au')} className={SAISIE} />
          </div>
          {erreurCode && <p role="alert" className={`text-[13px] ${corpsFort} text-[color:var(--v2-color-rouge)]`}>{erreurCode}</p>}
          <button type="button" onClick={creerCode} disabled={creation || nouveau.code.length < 3} className={`h-10 rounded-full bg-[color:var(--v2-color-accent)] px-4 text-[14px] ${corpsFort} text-white disabled:opacity-40`}>
            {creation ? t('Création…') : t('Créer le code')}
          </button>
        </div>
      </section>

      {envois.length > 0 && (
        <section className="mt-5">
          <h2 className={`mb-2 text-[15px] ${corpsFort}`}>{t('Offres envoyées')}</h2>
          <ul className="divide-y divide-[color:var(--v2-filet)] rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)]">
            {envois.map(p => (
              <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className={`min-w-0 truncate text-[14px] ${corpsFort}`}>{p.sujet}</span>
                <span className={`shrink-0 text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('{n} clients', { n: p.envoyes })} · {quand(p.date)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {grandEcran && note}
      </div>
      </div>

      {!grandEcran && note}
    </div>
  )
}
