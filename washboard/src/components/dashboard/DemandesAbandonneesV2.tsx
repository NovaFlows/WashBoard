'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronLeft, Mail, MessageSquare, Phone, Trash2 } from 'lucide-react'
import { useT, useLocale } from '@/components/i18n/I18nProvider'
import { lienAppel, lienEmail, lienSms, messageRelance } from '@/lib/demandesAbandonnees'
import ModeleRelanceV2 from '@/components/dashboard/ModeleRelanceV2'

// « Demandes non terminées » (offre Pro) : les visiteurs de la page de réservation qui ont donné leurs coordonnées sans
// réserver. Le laveur les rappelle ou leur écrit, puis les marque « contacté » ou « ne plus relancer ».

const police = '[font-family:var(--font-archivo)]'
const corps = `${police} [font-weight:var(--v2-type-corps-poids)] [font-stretch:var(--v2-type-corps-largeur)]`
const corpsFort = `${police} [font-weight:var(--v2-type-corps-fort-poids)] [font-stretch:var(--v2-type-corps-largeur)]`
const titre = `${police} [font-weight:var(--v2-type-titre-poids)] [font-stretch:var(--v2-type-titre-largeur)] tracking-[var(--v2-type-titre-tracking)]`

export type DemandeLigne = {
  id: string
  nom: string | null
  email: string | null
  telephone: string | null
  prestation: string | null
  /** Créneau visé (ISO), s'il avait été choisi. */
  creneau: string | null
  /** Dernière activité (ISO). */
  maj: string
  statut: 'en_cours' | 'contactee' | 'ignoree'
}

function ilYA(iso: string, t: (s: string, v?: Record<string, string | number>) => string): string {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000))
  if (min < 60) return t('il y a {n} min', { n: min })
  const h = Math.round(min / 60)
  if (h < 48) return t('il y a {n} h', { n: h })
  return t('il y a {n} j', { n: Math.round(h / 24) })
}

export default function DemandesAbandonneesV2({ nomLaveur, demandes, fuseau, modeleMessage = null, lienReservation = '' }: {
  nomLaveur: string; demandes: DemandeLigne[]; fuseau: string
  /** Message de relance écrit par le laveur (null = message par défaut). */
  modeleMessage?: string | null
  /** Lien public de réservation du laveur, glissé dans le message ({lien}). */
  lienReservation?: string
}) {
  const t = useT()
  const loc = useLocale()
  const router = useRouter()
  const [liste, setListe] = useState(demandes)
  const [onglet, setOnglet] = useState<'a_rappeler' | 'contactees'>('a_rappeler')
  const [erreur, setErreur] = useState<string | null>(null)
  const [modele, setModele] = useState<string | null>(modeleMessage)

  const aRappeler = liste.filter(d => d.statut === 'en_cours')
  const contactees = liste.filter(d => d.statut === 'contactee')
  const visibles = onglet === 'a_rappeler' ? aRappeler : contactees

  async function maj(id: string, statut: 'contactee' | 'ignoree' | 'en_cours') {
    setErreur(null)
    const r = await fetch(`/api/demandes-abandonnees/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ statut }) })
    if (!r.ok) { setErreur(t('Impossible de mettre à jour cette demande. Réessayez.')); return }
    // « Ne plus relancer » : la demande disparaît de la liste (le serveur la garde pour ne pas la recréer).
    setListe(prev => statut === 'ignoree' ? prev.filter(d => d.id !== id) : prev.map(d => d.id === id ? { ...d, statut } : d))
    router.refresh()
  }
  async function supprimer(id: string) {
    setErreur(null)
    const r = await fetch(`/api/demandes-abandonnees/${id}`, { method: 'DELETE' })
    if (!r.ok) { setErreur(t('Impossible de supprimer cette demande. Réessayez.')); return }
    setListe(prev => prev.filter(d => d.id !== id))
  }

  const quand = (iso: string) => new Date(iso).toLocaleString(loc, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: fuseau })

  return (
    <div className={`max-w-3xl mx-auto -mx-3 sm:-mx-4 -mt-6 px-3 sm:px-4 pt-3 pb-6 bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] ${police}`}>
      <div className="flex items-center gap-1 pb-3">
        <Link href="/dashboard/clients" aria-label={t('Retour à Clients')} className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center text-[color:var(--v2-color-encre)]">
          <ChevronLeft size={22} strokeWidth={2} />
        </Link>
        <div className="min-w-0">
          <h1 className={`text-[21px] leading-none ${titre}`}>{t('Prospects')}</h1>
          <p className={`mt-1.5 text-[13px] leading-relaxed ${corps} text-[color:var(--v2-color-gris)]`}>{t('Ces personnes sont venues sur votre page de réservation et ont laissé leurs coordonnées, mais n’ont pas terminé la réservation. Rappelez-les pour les aider à finir. Elles disparaissent d’elles-mêmes dès qu’elles réservent.')}</p>
        </div>
      </div>

      <ModeleRelanceV2 modele={modele} nomLaveur={nomLaveur} lien={lienReservation} onEnregistre={setModele} />

      <div className="mb-3 flex gap-2" role="tablist">
        {([['a_rappeler', t('À rappeler'), aRappeler.length], ['contactees', t('Contactés'), contactees.length]] as const).map(([cle, libelle, n]) => (
          <button key={cle} type="button" role="tab" aria-selected={onglet === cle} onClick={() => setOnglet(cle)}
            className={`h-9 rounded-full px-3.5 text-[13px] ${corpsFort} ${onglet === cle ? 'bg-[color:var(--v2-color-encre)] text-[color:var(--v2-color-surface)]' : 'border border-[color:var(--v2-filet)] text-[color:var(--v2-color-gris)]'}`}>
            {libelle} · {n}
          </button>
        ))}
      </div>

      {erreur && <p role="alert" className={`mb-3 rounded-[var(--v2-radius-carte)] border border-[color:var(--v2-color-rouge)] px-3.5 py-2.5 text-[13px] ${corps}`}>{erreur}</p>}

      {visibles.length === 0 ? (
        <p className={`rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] px-4 py-6 text-center text-[14px] ${corps} text-[color:var(--v2-color-gris)]`}>
          {onglet === 'a_rappeler' ? t('Aucun prospect à rappeler pour le moment. Quand un visiteur laisse ses coordonnées sur votre page de réservation sans la terminer, il apparaît ici aussitôt.') : t('Aucune demande marquée comme contactée.')}
        </p>
      ) : (
        <ul className="space-y-2.5">
          {visibles.map(d => {
            const message = messageRelance(nomLaveur, d.nom, d.prestation, modele, lienReservation)
            return (
              <li key={d.id} className="rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] px-4 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className={`truncate text-[15px] ${corpsFort}`}>{d.nom ?? t('Visiteur sans nom')}</p>
                    <p className={`mt-0.5 break-all text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{[d.telephone, d.email].filter(Boolean).join(' · ')}</p>
                  </div>
                  <span className={`shrink-0 text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{ilYA(d.maj, t)}</span>
                </div>
                {(d.prestation || d.creneau) && (
                  <p className={`mt-1.5 text-[13px] ${corps}`}>
                    {[d.prestation, d.creneau ? t('Créneau visé : {date}', { date: quand(d.creneau) }) : null].filter(Boolean).join(' · ')}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {d.telephone && (
                    <>
                      <a href={lienAppel(d.telephone)} className={`inline-flex h-9 items-center gap-1.5 rounded-full bg-[color:var(--v2-color-accent)] px-3.5 text-[13px] ${corpsFort} text-white`}>
                        <Phone size={14} strokeWidth={2.2} aria-hidden /> {t('Appeler')}
                      </a>
                      <a href={lienSms(d.telephone, message)} className={`inline-flex h-9 items-center gap-1.5 rounded-full border border-[color:var(--v2-filet)] px-3.5 text-[13px] ${corpsFort}`}>
                        <MessageSquare size={14} strokeWidth={2.2} aria-hidden /> {t('SMS')}
                      </a>
                    </>
                  )}
                  {d.email && (
                    <a href={lienEmail(d.email, t('Votre réservation'), message)} className={`inline-flex h-9 items-center gap-1.5 rounded-full border border-[color:var(--v2-filet)] px-3.5 text-[13px] ${corpsFort}`}>
                      <Mail size={14} strokeWidth={2.2} aria-hidden /> {t('E-mail')}
                    </a>
                  )}
                  {d.statut === 'en_cours' ? (
                    <button type="button" onClick={() => maj(d.id, 'contactee')} className={`h-9 rounded-full border border-[color:var(--v2-filet)] px-3.5 text-[13px] ${corpsFort}`}>{t('Marquer comme contacté')}</button>
                  ) : (
                    <button type="button" onClick={() => maj(d.id, 'en_cours')} className={`h-9 rounded-full border border-[color:var(--v2-filet)] px-3.5 text-[13px] ${corpsFort}`}>{t('Remettre à rappeler')}</button>
                  )}
                  <button type="button" onClick={() => maj(d.id, 'ignoree')} className={`h-9 rounded-full px-2.5 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Ne plus relancer')}</button>
                  <button type="button" onClick={() => supprimer(d.id)} aria-label={t('Supprimer')} className="ml-auto flex h-9 w-9 items-center justify-center text-[color:var(--v2-color-gris)]">
                    <Trash2 size={16} strokeWidth={2} />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <p className={`mt-4 text-[12px] leading-relaxed ${corps} text-[color:var(--v2-color-gris)]`}>
        {t('Les coordonnées sont gardées 30 jours puis supprimées. « Ne plus relancer » empêche cette personne de réapparaître ici.')}
      </p>
      <p className={`mt-2 text-[12px] leading-relaxed ${corps} text-[color:var(--v2-color-gris)]`}>
        {t('Ces relances sont envoyées par vous et sous votre responsabilité. Respectez les règles du démarchage : l’accord de la personne avant un SMS ou un e-mail, toute réponse STOP, et la liste Bloctel avant un appel de prospection.')}
      </p>
    </div>
  )
}
