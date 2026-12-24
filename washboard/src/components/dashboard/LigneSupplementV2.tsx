'use client'

import { useState } from 'react'
import { corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { formatPrice } from '@/lib/pricing'
import { lireMontant, montantPrevu } from '@/lib/cloture'
import { refusModification } from '@/lib/prestationsRendezVous'
import { MAX_SUPPLEMENTS, MOTIF_MAX, supplementsDe, type ColonnesSupplement, type RdvAvecSupplements } from '@/lib/supplement'
import { useT } from '@/components/i18n/I18nProvider'

// Supplément sur un rendez-vous, dans sa fiche (téléphone et ordinateur) : montant libre et motif (lib/supplement.ts).

export type RdvSupplement = RdvAvecSupplements & {
  id: string
  client_email?: string | null
  saisie_par_laveur?: boolean | null
}

const euros = (n: number) => formatPrice(n).replace(/€$/, ' €')

export default function LigneSupplementV2({ rdv, onMaj }: { rdv: RdvSupplement; onMaj: (champs: ColonnesSupplement) => void }) {
  const t = useT()
  const [ouvert, setOuvert] = useState(false)
  const [motif, setMotif] = useState('')
  const [saisie, setSaisie] = useState('')
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  if (refusModification(rdv)) return null

  const presents = supplementsDe(rdv)
  const montant = lireMontant(saisie)
  const pret = !!motif.trim() && !!montant
  const prixActuel = montantPrevu(rdv)
  const clientPrevenu = !rdv.saisie_par_laveur && !!rdv.client_email?.trim()

  function fermer() {
    setOuvert(false)
    setMotif('')
    setSaisie('')
    setErreur(null)
  }

  async function envoyer(methode: 'POST' | 'DELETE', corpsRequete: object, fait: string) {
    setEnCours(true)
    setErreur(null)
    setInfo(null)
    try {
      const res = await fetch(`/api/bookings/${rdv.id}/supplement`, {
        method: methode,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpsRequete),
      })
      const json = await res.json().catch(() => null) as (Partial<ColonnesSupplement> & { error?: string; client_prevenu?: boolean }) | null
      if (!res.ok || typeof json?.booked_price !== 'number') { setErreur(t(json?.error ?? 'La modification a échoué.')); return }
      onMaj({ booked_price: json.booked_price, selected_addons: json.selected_addons ?? [] })
      fermer()
      setInfo(json.client_prevenu ? `${fait} ${t('Le client est prévenu par email.')}` : fait)
    } catch {
      setErreur(t('La modification a échoué. Vérifiez votre connexion.'))
    } finally {
      setEnCours(false)
    }
  }

  const champ = `h-11 w-full rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-3 text-[16px] ${corps} text-[color:var(--v2-color-encre)] focus:outline-none focus:ring-2 focus:ring-[color:var(--v2-color-accent)]/40`
  const messages = (
    <>
      {erreur && <p role="alert" className={`mt-2 text-[12.5px] ${corps}`} style={{ color: 'var(--v2-color-rouge)' }}>{erreur}</p>}
      {info && <p role="status" className={`mt-1 text-[12.5px] ${corps}`} style={{ color: 'var(--v2-color-vert)' }}>{info}</p>}
    </>
  )

  if (!ouvert) {
    return (
      <div className="px-1">
        <button
          type="button"
          onClick={() => { setOuvert(true); setInfo(null); setErreur(null) }}
          aria-expanded={false}
          className={`min-h-11 text-[13px] ${corpsFort}`}
          style={{ color: 'var(--v2-color-accent)' }}
        >
          {presents.length > 0 ? t('Ajouter ou retirer un supplément') : t('Ajouter un supplément')}
        </button>
        {messages}
      </div>
    )
  }

  return (
    <div className="mt-2 rounded-[var(--v2-radius-carte)] border border-[color:var(--v2-filet)] px-3.5 py-3" role="group" aria-label={t('Supplément')}>
      <div className="flex items-center justify-between gap-3">
        <p className={`text-[14px] ${corpsFort}`}>{t('Supplément')}</p>
        <button type="button" onClick={fermer} className={`min-h-11 shrink-0 px-1 text-[13px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>{t('Fermer')}</button>
      </div>

      {presents.length > 0 && (
        <ul className="mb-3 space-y-1">
          {presents.map(s => (
            <li key={s.id} className={`flex min-h-11 items-center justify-between gap-3 rounded-[var(--v2-radius-bouton)] bg-[color:var(--v2-filet)]/40 px-3 text-[14px] ${corps}`}>
              <span className="min-w-0 break-words">{s.label} · {euros(Number(s.price))}</span>
              <button
                type="button"
                disabled={enCours}
                onClick={() => envoyer('DELETE', { id: s.id }, t('Supplément retiré.'))}
                aria-label={t('Retirer « {nom} »', { nom: s.label })}
                className={`min-h-11 shrink-0 px-1 text-[13px] ${corpsFort} disabled:opacity-50`}
                style={{ color: 'var(--v2-color-rouge)' }}
              >
                {t('Retirer')}
              </button>
            </li>
          ))}
        </ul>
      )}

      {presents.length < MAX_SUPPLEMENTS && (
        <>
          <label htmlFor={`supp-motif-${rdv.id}`} className={`mb-1.5 block text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Motif, visible par le client')}</label>
          <input
            id={`supp-motif-${rdv.id}`}
            type="text"
            autoComplete="off"
            maxLength={MOTIF_MAX}
            value={motif}
            onChange={e => { setMotif(e.target.value); setErreur(null) }}
            placeholder={t('Ex. véhicule très sale')}
            className={champ}
          />
          <label htmlFor={`supp-montant-${rdv.id}`} className={`mb-1.5 mt-3 block text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Montant à ajouter (€)')}</label>
          <input
            id={`supp-montant-${rdv.id}`}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={saisie}
            onChange={e => { setSaisie(e.target.value); setErreur(null) }}
            placeholder="40"
            className={champ}
          />
          {montant ? (
            <p className={`mt-3 text-[14px] ${corps}`}>
              {t('Prix :')} <span className="tabular-nums">{euros(prixActuel)}</span> → <span className={`tabular-nums ${corpsFort}`}>{euros(Math.round((prixActuel + montant) * 100) / 100)}</span>
            </p>
          ) : null}
          <p className={`mt-1.5 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>
            {t('Mettez-vous d’accord avec le client avant.')} {clientPrevenu ? t('Le client sera prévenu par email.') : t('Le client ne reçoit pas de message.')}
          </p>
          <button
            type="button"
            onClick={() => envoyer('POST', { motif, montant }, t('Supplément ajouté.'))}
            disabled={enCours || !pret}
            className={`mt-2.5 h-11 w-full rounded-[var(--v2-radius-bouton)] text-[13.5px] ${corpsFort} disabled:opacity-50 transition-transform active:scale-[.97]`}
            style={{ background: 'var(--v2-color-accent)', color: 'var(--v2-color-sur-accent)' }}
          >
            {enCours ? t('Enregistrement…') : montant ? t('Ajouter {montant}', { montant: euros(montant) }) : t('Ajouter')}
          </button>
        </>
      )}
      {messages}
    </div>
  )
}
