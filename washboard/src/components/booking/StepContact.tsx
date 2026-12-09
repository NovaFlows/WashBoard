'use client'

import { useEffect, useState } from 'react'
import { Spinner } from '@/components/ui/Spinner'
import { normalizePhone, PAYS_TELEPHONE, type PaysTelephone } from '@/lib/phone'
import EncartAcompte from './EncartAcompte'
import RecapReservation from './RecapReservation'
import type { LigneRecap } from '@/lib/recapReservation'
import { useT } from '@/components/i18n/I18nProvider'

type Props = {
  isProfessional: boolean
  loading: boolean
  error: string | null
  onSubmit: (data: {
    client_name: string
    client_email: string
    client_phone: string
    notes?: string
    company_name?: string
    siret?: string
    billing_address?: string
    hp?: string
    acompte_accepte?: boolean
  }) => void
  onBack: () => void
  /** Vérification anti-robots (useVerificationRobot), visible seulement si Cloudflare le demande. */
  verification?: React.ReactNode
  accent?: string
  /** Acompte demandé par le laveur, annoncé AVANT la réservation (lib/acompte.ts). */
  acompte?: { montant: number; conditions: string[]; moyens?: string[] } | null
  /** Appelé à chaque frappe dans l'email ou le téléphone (carte de fidélité, EncartFidelite). */
  onCoordonnees?: (email: string, telephone: string, nom: string) => void
  /** Le laveur garde les coordonnées d'une demande non terminée (offre Pro) : on le dit au visiteur. */
  suiviDemande?: boolean
  /** Carte de fidélité du client, montrée une fois ses coordonnées tapées. */
  fidelite?: React.ReactNode
  /** Champ « J'ai un code promo » (ChampCodePromo), monté par le formulaire qui connaît le prix. */
  codePromo?: React.ReactNode
  /** Pays du laveur (d'après son téléphone) : un client luxembourgeois ou québécois tape son numéro sans zéro de tête. */
  pays?: PaysTelephone
  /** Prestation, date et total à relire avant de confirmer ; `null` = pas d'étape récapitulatif. */
  recap?: LigneRecap[] | null
}

export default function StepContact({ isProfessional, loading, error, onSubmit, onBack, accent = '#2563eb', acompte = null, onCoordonnees, fidelite = null, codePromo = null, pays, verification = null, suiviDemande = false, recap = null }: Props) {
  const t = useT()
  const [name,           setName]           = useState('')
  const [email,          setEmail]          = useState('')
  const [phone,          setPhone]          = useState('')
  const [phoneTouched,   setPhoneTouched]   = useState(false)
  const [notes,          setNotes]          = useState('')
  const [companyName,    setCompanyName]    = useState('')
  const [siret,          setSiret]          = useState('')
  const [siretTouched,   setSiretTouched]   = useState(false)
  const [billingAddress, setBillingAddress] = useState('')
  const [hp, setHp] = useState('') // honeypot anti-spam (caché aux humains)

  // Accepte aussi « +33 »/« 0033 » : refusé avant, alors que c'est la forme
  // que l'iPhone propose lui-même en autocomplétion — signalé par Alexandre
  // le 2026-10-04 en testant sur son téléphone. Même normalisation que
  // api/washer/route.ts et lib/phone.ts partout ailleurs dans le produit.
  const phoneDigits   = phone.replace(/\D/g, '')
  const phoneNormalise = normalizePhone(phone, pays)
  const exemplePhone = (pays && pays !== 'FR' ? PAYS_TELEPHONE.find(p => p.code === pays)?.exemple : null) ?? '06 00 00 00 00'
  const phoneValid  = phoneNormalise !== null
  useEffect(() => { onCoordonnees?.(email, phone, name) }, [email, phone, name, onCoordonnees])
  const phoneError  = phoneTouched && !phoneValid

  // Numéro IDE suisse (CHE-123.456.789) : on garde « CHE » devant les 9 chiffres.
  const estIde      = /^\s*CHE/i.test(siret)
  const siretDigits = estIde ? `CHE${siret.replace(/\D/g, '')}` : siret.replace(/\D/g, '')
  const siretValid  = estIde ? siretDigits.length === 12 : [10, 14].includes(siretDigits.length)
  const siretError  = siretTouched && !siretValid

  const proFieldsValid = !isProfessional || (companyName.trim().length >= 2 && siretValid)

  // Case « j'accepte les conditions de l'acompte » (2026-10-19) : obligatoire dès qu'un acompte
  // est demandé, le serveur la vérifie aussi.
  const [acompteAccepte, setAcompteAccepte] = useState(false)
  const champsRemplis = !!name.trim() && email.includes('@') && phoneValid && proFieldsValid
  const [relecture, setRelecture] = useState(false)
  // Les coordonnées d'abord, le récapitulatif ensuite : l'acompte s'accepte au moment de confirmer.
  const enSaisie = !!recap && !relecture
  const canSubmit = champsRemplis && (enSaisie || !acompte || acompteAccepte)

  const inputClass = "w-full border border-slate-300 dark:border-slate-600 rounded-xl px-4 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 transition-shadow"
  const labelClass = "block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"

  function handleSubmit() {
    if (!canSubmit || !phoneNormalise) return
    if (enSaisie) { setRelecture(true); return }
    onSubmit({
      client_name:  name,
      client_email: email,
      client_phone: phoneNormalise,
      notes:        notes.trim() || undefined,
      hp,
      // Le serveur exige cette preuve dès qu'un acompte est demandé (route bookings) : sans
      // elle, la case cochée ne servait à rien et la réservation était refusée.
      ...(acompte ? { acompte_accepte: true } : {}),
      ...(isProfessional && {
        company_name:    companyName.trim(),
        siret:           siretDigits,
        billing_address: billingAddress.trim() || undefined,
      }),
    })
  }

  return (
    <div className="text-slate-900 dark:text-slate-100">
      {recap && relecture && <div className="mb-4"><RecapReservation onModifier={() => setRelecture(false)} lignes={[...recap.slice(0, -1),
        { titre: t('Vos coordonnées'), valeur: [name.trim(), phone.trim(), email.trim()].join('\n') },
        ...recap.slice(-1)]} /></div>}
      <div hidden={!!recap && relecture}>
      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-1">{t('Vos coordonnées')}</h2>
      <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">{t('Pour vous confirmer le rendez-vous')}</p>

      {/* Infos professionnelles */}
      {isProfessional && (
        <div className="mb-5 space-y-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 border border-slate-200 dark:border-slate-700">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">{t('Informations société')}</p>

          <div>
            <label className={labelClass}>{t('Raison sociale')} <span className="text-red-500">*</span></label>
            <input
              type="text"
              value={companyName}
              onChange={e => setCompanyName(e.target.value)}
              placeholder={t('ACME SAS')}
              className={inputClass}
              style={{ '--tw-ring-color': accent } as React.CSSProperties}
            />
          </div>

          <div>
            <label className={labelClass}>{t('Numéro SIRET (ou BCE, IDE)')} <span className="text-red-500">*</span></label>
            <input
              type="text"
              value={siret}
              onChange={e => setSiret(e.target.value)}
              onBlur={() => setSiretTouched(true)}
              placeholder="123 456 789 01234"
              maxLength={18}
              className={`${inputClass} ${siretError ? 'border-red-400 dark:border-red-500 focus:ring-red-400' : ''}`}
              style={!siretError ? { '--tw-ring-color': accent } as React.CSSProperties : undefined}
            />
            {siretError ? (
              <p className="mt-1.5 text-xs text-red-500 flex items-center gap-1">
                <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>
                </svg>
                {estIde
                  ? t('Numéro IDE : CHE suivi de 9 chiffres (CHE-123.456.789)')
                  : siretDigits.length < 14 ? t('Numéro incomplet ({length} chiffres : 10 pour un n° BCE, 14 pour un SIRET)', { length: siretDigits.length }) : t('Numéro trop long — 14 chiffres attendus')}
              </p>
            ) : (
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{t('14 chiffres sans espaces (Suisse : CHE-123.456.789)')}</p>
            )}
          </div>

          <div>
            <label className={labelClass}>{t('Adresse de facturation')} <span className="text-slate-400 font-normal">{t('(optionnel)')}</span></label>
            <input
              type="text"
              value={billingAddress}
              onChange={e => setBillingAddress(e.target.value)}
              placeholder={t('Identique à l\'adresse d\'intervention si vide')}
              className={inputClass}
              style={{ '--tw-ring-color': accent } as React.CSSProperties}
            />
          </div>
        </div>
      )}

      {/* Honeypot anti-spam : invisible aux humains, rempli par les bots.
          Le nom ne doit ressembler à AUCUN champ connu (« website », « company »…) :
          Chrome et les gestionnaires de mots de passe remplissent ces noms
          automatiquement en ignorant autocomplete="off", ce qui faisait passer de
          vrais clients pour des bots et perdait silencieusement leur réservation.
          Les attributs data-* ci-dessous demandent à 1Password/LastPass de passer. */}
      <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, overflow: 'hidden' }}>
        <label>{t('Ne pas remplir ce champ')}
          <input
            type="text"
            name="wb-confirm-c7f3"
            tabIndex={-1}
            autoComplete="off"
            data-lpignore="true"
            data-1p-ignore="true"
            data-form-type="other"
            value={hp}
            onChange={e => setHp(e.target.value)}
          />
        </label>
      </div>

      {/* Infos contact */}
      <div className="space-y-4 mb-6">
        <div>
          <label className={labelClass}>{isProfessional ? t('Nom du contact') : t('Prénom et nom')}</label>
          <input
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder={isProfessional ? t('Marie Dupont') : t('Jean Dupont')}
            className={inputClass}
            style={{ '--tw-ring-color': accent } as React.CSSProperties}
          />
        </div>
        <div>
          <label className={labelClass}>{t('Email')}</label>
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder={t('jean@email.com')}
            className={inputClass}
            style={{ '--tw-ring-color': accent } as React.CSSProperties}
          />
        </div>
        <div>
          <label className={labelClass}>{t('Téléphone')}</label>
          <input
            type="tel"
            value={phone}
            onChange={e => setPhone(e.target.value)}
            onBlur={() => setPhoneTouched(true)}
            placeholder={exemplePhone}
            className={`${inputClass} ${phoneError ? 'border-red-400 dark:border-red-500 focus:ring-red-400' : ''}`}
            style={!phoneError ? { '--tw-ring-color': accent } as React.CSSProperties : undefined}
          />
          {phoneError && (
            <p className="mt-1.5 text-xs text-red-500 flex items-center gap-1">
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>
              </svg>
              {phoneDigits.length < 10 ? t('Numéro trop court ({length}/10 chiffres)', { length: phoneDigits.length }) : t('Numéro trop long — 10 chiffres attendus')}
            </p>
          )}
        </div>
        <div>
          <label className={labelClass}>
            {t('Note pour le laveur')} <span className="text-slate-400 font-normal">{t('(optionnel)')}</span>
          </label>
          <textarea
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder={t('N° d\'appartement, code portail, couleur du véhicule, accès particulier…')}
            rows={3}
            className={`${inputClass} resize-none`}
            style={{ '--tw-ring-color': accent } as React.CSSProperties}
          />
        </div>
      </div>
      </div>

      {verification}

      {error && (
        <div className="mb-4 p-3.5 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl flex items-start gap-2">
          <svg className="w-4 h-4 text-red-500 mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>
          </svg>
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
        </div>
      )}

      {fidelite && <div className="mb-4">{fidelite}</div>}
      {codePromo && <div className="mb-4">{codePromo}</div>}
      {suiviDemande && <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">{t('Si vous quittez cette page sans réserver, le laveur pourra vous rappeler pour vous aider à finir. Vos coordonnées sont supprimées au bout de 30 jours.')}</p>}
      <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">{t('Le laveur pourra vous envoyer ses offres par e-mail. Vous pouvez vous désinscrire à tout moment depuis chaque message.')}</p>
      {acompte && !enSaisie && <div className="mb-4">
        <EncartAcompte montant={acompte.montant} conditions={acompte.conditions} moyens={acompte.moyens} />
        <label className="mt-3 flex items-start gap-3 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
          <input type="checkbox" checked={acompteAccepte} onChange={e => setAcompteAccepte(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300" />
          <span>{t('J’ai lu et j’accepte les conditions de l’acompte.')}</span>
        </label>
      </div>}

      <div className="flex gap-3">
        <button
          onClick={recap && relecture ? () => setRelecture(false) : onBack}
          disabled={loading}
          className="flex-1 py-3 px-4 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 font-semibold rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-40 text-sm"
        >
          {t('Retour')}
        </button>
        <button
          onClick={handleSubmit}
          disabled={!canSubmit || loading}
          className="flex-1 py-3 px-4 text-white font-semibold rounded-xl disabled:opacity-40 disabled:cursor-not-allowed transition-opacity hover:opacity-90 text-sm"
          style={{ backgroundColor: accent }}
        >
          {loading ? (
            <span className="flex items-center justify-center gap-2">
              <Spinner />
              {t('Envoi en cours...')}
            </span>
          ) : enSaisie ? t('Voir le récapitulatif') : t('Confirmer la réservation')}
        </button>
      </div>
    </div>
  )
}
