'use client'

import { COLONNES } from '@/components/dashboard/FeuilleV2'
import { useState, type InputHTMLAttributes } from 'react'
import { CalendarCheck, Check, ChevronRight, Eye, PenLine, Plus, Send, X } from 'lucide-react'
import { CHAMP, ETIQUETTE, Feuille, PRESSION, corps, corpsFort, puce, titre } from '@/components/dashboard/FeuilleV2'
import AdresseV2 from '@/components/dashboard/AdresseV2'
import { Constat } from '@/components/dashboard/PrestationsUiV2'
import { useLocale, useT } from '@/components/i18n/I18nProvider'
import PapierContrat from '@/components/contrats/PapierContrat'
import { instantSaisi, saisieDe } from '@/lib/dateUtils'
import { whatsappDigits } from '@/lib/phone'
import { formatDureeFr } from '@/lib/pricing'
import {
  DUREES_MOIS, LIBELLE_RYTHME, LIGNES_MAX, RYTHMES, composerPapier, detailLignes, euros, finDuContrat, lireSaisie, manqueAuModele, totalLignes,
  type ModeleContrat, type Papier, type Rythme, type SaisieContrat,
} from '@/lib/contrats'
import { appelContrats } from '@/lib/contratsApi'
import { CLAIR, GRIS, NOIR, SURFACE, messageContrat } from './communs'

export type PrestationContrat = { id: string; nom: string; prix: number; duree: number }
type LigneSaisie = { cle: number; designation: string; quantite: string; prix: string }

const DUREES = [30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 480]
const nombre = (v: string) => Number(v.replace(',', '.').replace(/\s/g, '') || NaN)
const enLettres = (jour: string, loc = 'fr-FR') =>
  new Date(`${jour}T12:00:00Z`).toLocaleDateString(loc, { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

/** « Nouveau contrat » : le laveur remplit, voit la feuille, puis l'envoie à signer par e-mail ou par WhatsApp. Ou il saisit un
 *  contrat déjà signé ailleurs (Alexandre, 2026-12-26) : rien ne part au client, les lavages se posent tout de suite. */
export default function FeuilleContratEntrepriseV2({ modele, vendeur, prestations, fuseau, onClose, onModele, onCree }: {
  modele: ModeleContrat; vendeur: Papier['vendeur']; prestations: PrestationContrat[]; fuseau: string
  onClose: () => void; onModele: () => void; onCree: () => void
}) {
  const t = useT()
  const loc = useLocale()
  const [mode, setMode] = useState<'signer' | 'existant' | null>(null)
  const existant = mode === 'existant'
  const [client, setClient] = useState({ entreprise: '', siret: '', nom: '', email: '', telephone: '', adresse: '' })
  const [lignes, setLignes] = useState<LigneSaisie[]>([{ cle: 0, designation: '', quantite: '1', prix: '' }])
  const [rythme, setRythme] = useState<Rythme>('mois')
  const [forfait, setForfait] = useState<string | null>(null)
  const [date, setDate] = useState('')
  const [heure, setHeure] = useState('09:00')
  const [duree, setDuree] = useState(60)
  const [mois, setMois] = useState<number | null>(null)
  const [fin, setFin] = useState('')
  const [ajoute, setAjoute] = useState<{ nom: string; poses: number; aPlacer: string[] } | null>(null)
  const [apercu, setApercu] = useState<Papier | null>(null)
  const [envoi, setEnvoi] = useState<'email' | 'whatsapp' | 'existant' | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [cree, setCree] = useState<{ lien: string | null; envoye: boolean; par: 'email' | 'whatsapp'; saisie: SaisieContrat } | null>(null)

  if (!mode) return <Feuille titre={t('Nouveau contrat')} onClose={onClose}>
    <div className={SURFACE}><ul className="divide-y divide-[color:var(--v2-filet)]">
      {([['signer', PenLine, t('Faire signer un contrat'), t('Votre client le lit et le signe en ligne.')],
        ['existant', CalendarCheck, t('J’ai déjà un contrat signé'), t('Vous le saisissez, ses lavages se placent dans votre agenda. Rien n’est envoyé au client.')]] as const).map(([cle, Icone, haut, bas]) =>
        <li key={cle}><button type="button" onClick={() => setMode(cle)} className="flex w-full items-center gap-3 px-3.5 py-3.5 text-left transition-colors active:bg-[color:var(--v2-filet)]">
          <Icone size={20} aria-hidden className="shrink-0 text-[color:var(--v2-color-accent)]" />
          <span className="min-w-0 flex-1"><span className={`block text-[15px] ${corpsFort}`}>{haut}</span><span className={`mt-0.5 block text-[13px] leading-snug ${corps} ${GRIS}`}>{bas}</span></span>
          <ChevronRight size={18} aria-hidden className={`shrink-0 ${GRIS}`} />
        </button></li>)}
    </ul></div>
  </Feuille>

  const manque = existant ? null : manqueAuModele('entreprise', modele)
  if (manque) return <Feuille titre={t('Nouveau contrat')} onClose={onClose}
    pied={<button type="button" onClick={onModele} className={`${NOIR} w-full`} style={PRESSION}>{t('Ouvrir le modèle')}</button>}>
    <p className={`text-[15px] leading-relaxed ${corps}`}>{t(manque)}</p>
  </Feuille>

  const majLigne = (cle: number, champs: Partial<LigneSaisie>) => setLignes(l => l.map(x => (x.cle === cle ? { ...x, ...champs } : x)))
  function ajouter(p?: PrestationContrat) {
    const neuve = { cle: Math.max(...lignes.map(l => l.cle)) + 1, designation: p?.nom ?? '', quantite: '1', prix: p ? String(p.prix).replace('.', ',') : '' }
    // La première prestation choisie remplit la ligne vide au lieu d'en ajouter une.
    const vide = !!p && lignes.length === 1 && !lignes[0].designation && !lignes[0].prix
    setLignes(vide ? [neuve] : [...lignes, neuve])
    if (vide) setDuree(Math.max(30, p.duree))
  }
  const chiffrees = lignes.map(l => ({ designation: l.designation, quantite: Number(l.quantite) || 0, prix: nombre(l.prix) }))
  const total = totalLignes(chiffrees.map(l => ({ ...l, prix: l.prix || 0 })))

  function lire(): SaisieContrat | null {
    const lu = lireSaisie({
      ...client, lignes: chiffrees, rythme, forfait: forfait === null ? null : nombre(forfait), dureeMinutes: duree, mois, finLe: fin || null,
      premierLe: date && heure ? instantSaisi(date, heure, fuseau).toISOString() : '',
    }, new Date(), existant)
    setErreur(lu.ok ? null : lu.erreur)
    return lu.ok ? lu.saisie : null
  }
  function voir() {
    const s = lire()
    if (!s) return
    const premier = saisieDe(new Date(s.premierLe), fuseau).date
    setApercu(composerPapier(modele, {
      genre: 'entreprise', prestation: detailLignes(s.lignes, s.forfait !== null), adresse: s.adresse, rythme: s.rythme,
      prix: s.forfait ?? totalLignes(s.lignes), forfait: s.forfait !== null, premier: enLettres(premier), fin: s.mois ? enLettres(finDuContrat(premier, s.mois)) : null,
    }, vendeur, { nom: s.nom, entreprise: s.entreprise || null, siret: s.siret || null, adresse: s.adresse }))
  }
  async function creer(par: 'email' | 'whatsapp') {
    const s = lire()
    if (!s || envoi) return
    if (par === 'email' && !s.email) { setErreur('Indiquez l’e-mail du client.'); return }
    if (par === 'whatsapp' && !s.telephone) { setErreur('Indiquez le téléphone du client.'); return }
    setEnvoi(par)
    try {
      const r = await appelContrats<{ lien: string | null; envoye: boolean }>('', 'POST', { ...s, envoyer: par === 'email' })
      setCree({ ...r, par, saisie: s })
      onCree()
    } catch (e) {
      setErreur((e as Error).message)
    } finally {
      setEnvoi(null)
    }
  }

  async function ajouterExistant() {
    const s = lire()
    if (!s || envoi) return
    setEnvoi('existant')
    try {
      const r = await appelContrats<{ poses: number; aPlacer: string[] }>('', 'POST', { ...s, existant: true })
      setAjoute({ ...r, nom: s.entreprise || s.nom })
      onCree()
    } catch (e) {
      setErreur((e as Error).message)
    } finally {
      setEnvoi(null)
    }
  }

  if (ajoute) return <Feuille titre={t('Contrat ajouté')} onClose={onClose}
    pied={<button type="button" onClick={onClose} className={`${NOIR} w-full`} style={PRESSION}>{t('Fermer')}</button>}>
    <p className={`flex items-start gap-2.5 text-[15px] leading-relaxed ${corps}`}>
      <Check size={20} aria-hidden className="mt-0.5 shrink-0" style={{ color: 'var(--v2-color-vert)' }} />
      {ajoute.poses === 0 ? t('Le contrat de {nom} est enregistré. Ses lavages se placeront au fur et à mesure, deux mois à l’avance.', { nom: ajoute.nom })
        : ajoute.poses === 1 ? t('Le prochain lavage de {nom} est dans votre agenda. Les suivants s’ajouteront tout seuls.', { nom: ajoute.nom })
          : t('Les {n} prochains lavages de {nom} sont dans votre agenda. Les suivants s’ajouteront tout seuls.', { n: ajoute.poses, nom: ajoute.nom })}
    </p>
    {ajoute.aPlacer.length > 0 && <div className="mt-3"><Constat ton="ambre">
      {t('Ces dates sont déjà prises ou fermées dans votre agenda : {dates}. Retrouvez-les dans « Dates à placer ». Si vous y aviez déjà noté ces lavages à la main, touchez « Sauter ».', { dates: ajoute.aPlacer.map(d => enLettres(d, loc)).join(', ') })}
    </Constat></div>}
  </Feuille>

  if (cree) {
    const { saisie, lien, envoye, par } = cree
    const nom = saisie.entreprise || saisie.nom
    return <Feuille titre={envoye ? t('Contrat envoyé') : t('Contrat prêt')} onClose={onClose}
      pied={<button type="button" onClick={onClose} className={`${CLAIR} w-full`} style={PRESSION}>{t('Fermer')}</button>}>
      <p className={`flex items-start gap-2.5 text-[15px] leading-relaxed ${corps}`}>
        <Check size={20} aria-hidden className="mt-0.5 shrink-0" style={{ color: 'var(--v2-color-vert)' }} />
        {envoye ? t('{nom} l’a reçu par e-mail. Vous serez prévenu dès sa signature, et les lavages se placeront dans votre agenda.', { nom })
          : t('Envoyez maintenant le lien à {nom}. Vous serez prévenu dès sa signature.', { nom })}
      </p>
      {par === 'email' && !envoye && <div className="mt-3"><Constat ton="ambre">{t('L’e-mail n’est pas parti. Ouvrez le contrat dans la liste pour le renvoyer.')}</Constat></div>}
      {!envoye && lien && saisie.telephone && <a href={`https://wa.me/${whatsappDigits(saisie.telephone)}?text=${encodeURIComponent(messageContrat(saisie.nom, vendeur.nom, lien))}`}
        target="_blank" rel="noopener noreferrer" className={`${NOIR} mt-4 w-full`} style={PRESSION}><Send size={16} aria-hidden />{t('Ouvrir WhatsApp')}</a>}
    </Feuille>
  }

  if (apercu) return <Feuille titre={t('Aperçu')} sousTitre={t('Ce que votre client va lire et signer')} onClose={() => setApercu(null)}
    pied={<button type="button" onClick={() => setApercu(null)} className={`${NOIR} w-full`} style={PRESSION}>{t('Retour au contrat')}</button>}>
    <div className="-mx-2 border border-[color:var(--v2-filet)]"><PapierContrat papier={apercu} /></div>
  </Feuille>

  const champ = (cle: keyof typeof client, libelle: string, props: InputHTMLAttributes<HTMLInputElement> = {}) => <div className="mb-3 min-w-0">
    <label className={ETIQUETTE} htmlFor={`contrat-${cle}`}>{libelle}</label>
    <input id={`contrat-${cle}`} className={CHAMP} value={client[cle]} autoComplete="off" onChange={e => setClient(c => ({ ...c, [cle]: e.target.value }))} {...props} />
  </div>
  const euro = <span className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 ${GRIS}`} aria-hidden>€</span>
  const choix = (actif: boolean, libelle: string, onClick: () => void) => <button key={libelle} type="button" aria-pressed={actif} onClick={onClick} className={puce(actif)}>{libelle}</button>

  return <Feuille titre={existant ? t('Contrat déjà signé') : t('Nouveau contrat')} sousTitre={t('Pour une entreprise ou un client régulier')} deuxColonnes onClose={onClose} pied={<>
    {erreur && <div className="mb-2.5"><Constat ton="rouge" role="alert">{t(erreur)}</Constat></div>}
    {existant ? <button type="button" disabled={!!envoi} onClick={() => void ajouterExistant()} className={`${NOIR} w-full`} style={PRESSION}>{envoi ? t('Un instant…') : t('Ajouter à mon agenda')}</button> : <>
    <p className={`mb-2 text-[12.5px] ${corps} ${GRIS}`}>{t('Envoyer à signer')}</p>
    <div className="grid grid-cols-2 gap-2.5">
      <button type="button" disabled={!!envoi} onClick={() => void creer('whatsapp')} className={CLAIR} style={PRESSION}>{envoi === 'whatsapp' ? t('Envoi…') : t('Par WhatsApp')}</button>
      <button type="button" disabled={!!envoi} onClick={() => void creer('email')} className={NOIR} style={PRESSION}>{envoi === 'email' ? t('Envoi…') : t('Par e-mail')}</button>
    </div></>}
  </>}>
    <div className={COLONNES}><div>
    {champ('entreprise', t('Entreprise'), { maxLength: 120 })}
    {client.entreprise.trim() && champ('siret', t('SIRET (facultatif)'), { maxLength: 40 })}
    {champ('nom', t('Personne à contacter'), { maxLength: 120 })}
    <div className="grid grid-cols-2 gap-3">{champ('email', t('E-mail'), { type: 'email', autoCapitalize: 'none' })}{champ('telephone', t('Téléphone'), { type: 'tel' })}</div>
    {existant && <p className={`-mt-1 mb-3 text-[12.5px] leading-snug ${corps} ${GRIS}`}>{t('Facultatif. Avec son e-mail, votre client reçoit vos rappels habituels avant chaque lavage.')}</p>}
    <div className="mb-3 min-w-0">
      <label className={ETIQUETTE} htmlFor="contrat-adresse">{t('Adresse des lavages')}</label>
      <AdresseV2 id="contrat-adresse" valeur={client.adresse} onChange={v => setClient(c => ({ ...c, adresse: v.slice(0, 300) }))} />
    </div>

    <p className={ETIQUETTE}>{t('À chaque passage')}</p>
    {prestations.length > 0 && <div className="mb-2 -mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
      {prestations.map(p => <button key={p.id} type="button" disabled={lignes.length >= LIGNES_MAX} onClick={() => ajouter(p)} className={puce(false)}>{p.nom}</button>)}
    </div>}
    <div className={`${SURFACE} mb-3`}><ul className="divide-y divide-[color:var(--v2-filet)]">
      {lignes.map((l, i) => <li key={l.cle} className="px-3 py-2.5">
        <div className="flex items-center gap-1">
          <input aria-label={t('Prestation {n}', { n: i + 1 })} placeholder={t('Lavage d’une citadine')} className={CHAMP} value={l.designation} maxLength={120} onChange={e => majLigne(l.cle, { designation: e.target.value })} />
          {lignes.length > 1 && <button type="button" aria-label={t('Retirer la ligne {n}', { n: i + 1 })} onClick={() => setLignes(x => x.filter(y => y.cle !== l.cle))}
            className={`-mr-2 flex h-11 w-11 shrink-0 items-center justify-center ${GRIS}`}><X size={18} aria-hidden /></button>}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <span className="w-[64px]"><input aria-label={t('Quantité')} inputMode="numeric" className={`${CHAMP} text-center`} value={l.quantite} onChange={e => majLigne(l.cle, { quantite: e.target.value.replace(/\D/g, '').slice(0, 3) })} /></span>
          <span className={`text-[14px] ${corps} ${GRIS}`} aria-hidden>×</span>
          <span className="relative w-[112px]"><input aria-label={t('Prix à l’unité')} inputMode="decimal" className={`${CHAMP} pr-7 text-right`} value={l.prix} placeholder="0" onChange={e => majLigne(l.cle, { prix: e.target.value })} />{euro}</span>
        </div>
      </li>)}
      {lignes.length < LIGNES_MAX && <li><button type="button" onClick={() => ajouter()} className={`flex min-h-[48px] w-full items-center gap-2 px-3.5 text-[14.5px] ${corpsFort} text-[color:var(--v2-color-accent)]`}>
        <Plus size={16} aria-hidden />{t('Ajouter une ligne')}</button></li>}
    </ul></div>

    </div><div>
    <p className={ETIQUETTE}>{t('Rythme')}</p>
    <div className="mb-3 flex flex-wrap gap-2">{RYTHMES.map(r => choix(rythme === r, t(LIBELLE_RYTHME[r]), () => { setRythme(r); if (r === 'trimestre') setForfait(null) }))}</div>
    <p className={ETIQUETTE}>{t('Le client paie')}</p>
    <div className="mb-3 flex flex-wrap gap-2">
      {choix(forfait === null, t('À chaque passage'), () => setForfait(null))}
      {rythme !== 'trimestre' && choix(forfait !== null, t('Un forfait par mois'), () => setForfait(f => f ?? ''))}
    </div>
    {forfait !== null && <div className="mb-3">
      <label className={ETIQUETTE} htmlFor="contrat-forfait">{t('Forfait par mois')}</label>
      <span className="relative block w-[140px]"><input id="contrat-forfait" inputMode="decimal" className={`${CHAMP} pr-7 text-right`} value={forfait} onChange={e => setForfait(e.target.value)} />{euro}</span>
    </div>}

    <div className="grid grid-cols-2 gap-3">
      <div className="mb-3 min-w-0"><label className={ETIQUETTE} htmlFor="contrat-date">{existant ? t('Prochain passage') : t('Premier passage')}</label><input id="contrat-date" type="date" className={CHAMP} value={date} onChange={e => setDate(e.target.value)} /></div>
      <div className="mb-3 min-w-0"><label className={ETIQUETTE} htmlFor="contrat-heure">{t('Heure')}</label><input id="contrat-heure" type="time" className={CHAMP} value={heure} onChange={e => setHeure(e.target.value)} /></div>
    </div>
    <label className={ETIQUETTE} htmlFor="contrat-duree">{t('Durée d’un passage')}</label>
    <select id="contrat-duree" className={`${CHAMP} mb-3`} value={duree} onChange={e => setDuree(Number(e.target.value))}>
      {[...new Set([...DUREES, duree])].sort((a, b) => a - b).map(m => <option key={m} value={m}>{formatDureeFr(m)}</option>)}
    </select>
    {existant ? <div className="mb-3"><label className={ETIQUETTE} htmlFor="contrat-fin">{t('Fin du contrat (facultatif)')}</label>
      <input id="contrat-fin" type="date" className={CHAMP} value={fin} onChange={e => setFin(e.target.value)} /></div> : <>
    <p className={ETIQUETTE}>{t('Durée du contrat')}</p>
    <div className="mb-3 flex flex-wrap gap-2">
      {choix(mois === null, t('Sans engagement'), () => setMois(null))}
      {DUREES_MOIS.map(m => choix(mois === m, t('{n} mois', { n: m }), () => setMois(m)))}
    </div>
    {date && mois && <p className={`mb-3 text-[13px] ${corps} ${GRIS}`}>{t('Dernier jour : {date}', { date: enLettres(finDuContrat(date, mois), loc) })}</p>}</>}

    </div></div>
    <div className="flex items-baseline justify-between border-t border-[color:var(--v2-filet)] pt-3">
      <span className={`text-[14px] ${corps} ${GRIS}`}>{forfait === null ? t('Total par passage') : t('Forfait par mois')}</span>
      <span className={`text-[22px] ${titre}`}>{euros(forfait === null ? total : nombre(forfait) || 0)}</span>
    </div>
    {!existant && <button type="button" onClick={voir} className={`${CLAIR} mt-3 w-full`} style={PRESSION}><Eye size={17} aria-hidden />{t('Voir le contrat')}</button>}
  </Feuille>
}
