'use client'

import { useState } from 'react'
import { Download, Mail, Send } from 'lucide-react'
import { CHAMP, Feuille, PRESSION, corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { ConfirmationSuppression, Constat } from '@/components/dashboard/PrestationsUiV2'
import { useLocale, useT } from '@/components/i18n/I18nProvider'
import { instantSaisi } from '@/lib/dateUtils'
import { formatPhone, whatsappDigits } from '@/lib/phone'
import { LIBELLE_RYTHME, euros, type ContratListe } from '@/lib/contrats'
import { appelContrats } from '@/lib/contratsApi'
import { CLAIR, GRIS, NOIR, SURFACE, messageContrat } from './communs'

const ROUGE = `min-h-11 text-[14px] ${corpsFort} text-[color:var(--v2-color-rouge)]`

/** Un contrat ouvert depuis la liste : ce qu'il prévoit, ses dates à placer, et ce que le laveur peut faire. */
export default function FeuilleContratV2({ contrat: c, fini, fuseau, nomLaveur, onClose, onChange }: {
  contrat: ContratListe; fini: boolean; fuseau: string; nomLaveur: string; onClose: () => void; onChange: () => Promise<unknown>
}) {
  const t = useT()
  const loc = useLocale()
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [confirmer, setConfirmer] = useState<'arreter' | 'effacer' | null>(null)
  const nom = c.entreprise || c.nom
  // Une date seule (AAAA-MM-JJ) se lit en UTC : la passer dans le fuseau du laveur pourrait reculer d'un jour.
  const jour = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso)
    .toLocaleDateString(loc, { timeZone: iso.length === 10 ? 'UTC' : fuseau, weekday: 'long', day: 'numeric', month: 'long' })

  async function agir(demande: Record<string, unknown> | null, apres: () => void) {
    if (enCours) return
    setEnCours(true)
    setErreur(null)
    setMessage(null)
    try {
      await appelContrats(`/${c.id}`, demande ? 'POST' : 'DELETE', demande ?? undefined)
      await onChange()
      apres()
    } catch (e) {
      setErreur((e as Error).message)
    } finally {
      setEnCours(false)
    }
  }

  if (confirmer) return <ConfirmationSuppression
    titre={confirmer === 'arreter' ? t('Arrêter ce contrat ?') : t('Effacer ce contrat ?')}
    texte={confirmer === 'arreter' ? c.importe || !c.email ? t('Les prochains lavages de {nom} sortent de votre agenda. Pensez à prévenir votre client.', { nom }) : t('Les prochains lavages de {nom} sortent de votre agenda. Le client est prévenu par e-mail.', { nom })
      : c.importe ? t('Le contrat sort de votre liste. Les lavages déjà faits restent dans votre agenda.') : t('Le lien envoyé à {nom} ne marchera plus.', { nom })}
    enCours={enCours} erreur={erreur && t(erreur)}
    libelleAction={confirmer === 'arreter' ? t('Arrêter') : t('Effacer')} libelleEnCours={t('Un instant…')} libelleRetour={t('Retour')}
    onConfirmer={() => void agir(confirmer === 'arreter' ? { action: 'arreter' } : null, onClose)} onClose={() => { setErreur(null); setConfirmer(null) }} />

  const prix = euros(c.prix)
  const lignes = ([
    [t('Prestation'), c.prestation], [t('Rythme'), t(LIBELLE_RYTHME[c.rythme])],
    [t('Prix'), c.forfait ? t('{prix} par mois', { prix }) : t('{prix} par passage', { prix })],
    [t('Prochain lavage'), c.statut === 'actif' && !fini && c.prochain ? jour(c.prochain) : null],
    [t('Premier passage'), c.statut === 'envoye' ? jour(c.premier_le) : null],
    [t('Dernier jour'), c.fin_le && jour(c.fin_le)], [t('Signé le'), c.signe_le && jour(c.signe_le)], [t('Contrat'), c.importe ? t('Signé en dehors de WashBoard') : null], [t('Arrêté le'), c.arrete_le && jour(c.arrete_le)],
    [t('Téléphone'), c.telephone && formatPhone(c.telephone)], [t('E-mail'), c.email],
  ] as [string, string | null][]).filter(([, b]) => b)

  return <Feuille titre={nom} sousTitre={c.nom !== nom ? c.nom : undefined} onClose={onClose}>
    {c.statut === 'actif' && c.a_placer.length > 0 && <div className="mb-4 space-y-2.5">
      <Constat ton="ambre">{t('Ces lavages tombent sur un créneau pris ou un jour fermé. Choisissez un autre moment.')}</Constat>
      {c.a_placer.map(d => <DateAPlacer key={d} date={d} libelle={jour(d)} fuseau={fuseau} enCours={enCours}
        onPlacer={debut => void agir({ action: 'placer', date: d, scheduled_at: debut }, () => setMessage('Lavage ajouté à votre agenda.'))}
        onIgnorer={() => void agir({ action: 'ignorer', date: d }, () => {})} />)}
    </div>}
    <dl className="space-y-2.5">{lignes.map(([a, b]) => <div key={a} className="flex justify-between gap-4 text-[14px]">
      <dt className={`shrink-0 ${corps} ${GRIS}`}>{a}</dt><dd className={`min-w-0 break-words text-right ${corpsFort}`}>{b}</dd>
    </div>)}</dl>
    {erreur && <div className="mt-3"><Constat ton="rouge" role="alert">{t(erreur)}</Constat></div>}
    {message && <p role="status" className={`mt-3 text-[13.5px] ${corps}`} style={{ color: 'var(--v2-color-vert)' }}>{t(message)}</p>}
    <div className="mt-5 flex flex-col gap-2.5">
      {c.statut === 'envoye' && c.lien && c.telephone && <a href={`https://wa.me/${whatsappDigits(c.telephone)}?text=${encodeURIComponent(messageContrat(c.nom, nomLaveur, c.lien))}`}
        target="_blank" rel="noopener noreferrer" className={NOIR} style={PRESSION}><Send size={16} aria-hidden />{t('Envoyer par WhatsApp')}</a>}
      {c.statut === 'envoye' && c.email && <button type="button" disabled={enCours} onClick={() => void agir({ action: 'envoyer' }, () => setMessage('E-mail envoyé.'))}
        className={CLAIR} style={PRESSION}><Mail size={16} aria-hidden />{t('Renvoyer par e-mail')}</button>}
      {!c.importe && <a href={`/api/contrats/${c.id}/pdf`} className={CLAIR} style={PRESSION}><Download size={16} aria-hidden />{t('Télécharger le contrat')}</a>}
      {c.statut === 'actif' && !fini && <button type="button" onClick={() => setConfirmer('arreter')} className={ROUGE}>{t('Arrêter ce contrat')}</button>}
      {(c.statut === 'envoye' || c.statut === 'refuse' || (c.importe && c.statut === 'arrete')) && <button type="button" onClick={() => setConfirmer('effacer')} className={ROUGE}>{t('Effacer ce contrat')}</button>}
    </div>
  </Feuille>
}

function DateAPlacer({ date, libelle, fuseau, enCours, onPlacer, onIgnorer }: {
  date: string; libelle: string; fuseau: string; enCours: boolean; onPlacer: (debut: string) => void; onIgnorer: () => void
}) {
  const t = useT()
  const [jour, setJour] = useState(date)
  const [heure, setHeure] = useState('')
  return <div className={`${SURFACE} p-3`}>
    <p className={`text-[14.5px] first-letter:uppercase ${corpsFort}`}>{libelle}</p>
    <div className="mt-2 grid grid-cols-2 gap-2">
      <input type="date" aria-label={t('Nouveau jour')} className={CHAMP} value={jour} onChange={e => setJour(e.target.value)} />
      <input type="time" aria-label={t('Heure')} className={CHAMP} value={heure} onChange={e => setHeure(e.target.value)} />
    </div>
    <div className="mt-2 grid grid-cols-2 gap-2">
      <button type="button" disabled={enCours} onClick={onIgnorer} className={CLAIR}>{t('Sauter')}</button>
      <button type="button" disabled={enCours || !jour || !heure} onClick={() => onPlacer(instantSaisi(jour, heure, fuseau).toISOString())} className={NOIR}>{t('Placer')}</button>
    </div>
  </div>
}
