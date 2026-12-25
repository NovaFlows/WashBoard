'use client'

import { useEffect, useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import AddressAutocomplete from '@/components/ui/AddressAutocomplete'
import ChampTelephone from '@/components/ui/ChampTelephone'
import { compressImage } from '@/lib/imageCompression'
import { BESOIN_MAX, MAX_PHOTOS, POIDS_MAX_PHOTO, typePhoto } from '@/lib/demandesDevis'
import { demandeEnvoyee, retenirDemande, type DemandeEnvoyee } from '@/lib/devisMemoire'
import type { CodePaysChamp, Resultat } from '@/lib/phoneChamp'
import { useLocale, useT } from '@/components/i18n/I18nProvider'
import BookingAction from './BookingAction'
import SectionCard, { allerALaCarte } from './SectionCard'
import { useVerificationRobot } from './useVerificationRobot'
import { lirePro } from '@/lib/contrats'
import { objetDeCategorie, type ObjetReservation } from '@/lib/objetReservation'
import './booking.css'

// Onglet « Demander un devis » : trois cartes, comme la réservation. Aucun prix n'est affiché ni promis : c'est le laveur qui le fixe.

export type LaveurDevis = { id: string; name: string; indicatif_defaut?: CodePaysChamp }

type Photo = { id: string; fichier: File; apercu: string }
type Etape = 1 | 2 | 3

const CHAMP = 'w-full min-h-12 border border-zinc-300 dark:border-zinc-700 rounded-xl px-3 py-3 bg-white dark:bg-zinc-900 outline-none focus:border-zinc-500'
const EXEMPLES: Record<ObjetReservation, string> = {
  vehicule: 'Ex. voiture très sale après un chantier, boue sur les bas de caisse, intérieur à aspirer.',
  canape: 'Ex. canapé 3 places en tissu, taches de café sur deux coussins.',
  matelas: 'Ex. matelas 2 personnes, taches anciennes des deux côtés.',
  tapis: 'Ex. tapis en laine de 2 × 3 m, poils de chien et une tache de vin.',
  autre: 'Ex. ce qu’il faut nettoyer, sa taille, sa matière et les taches à enlever.',
}
const ETIQUETTE = 'block text-sm font-medium mb-2'

/** Photo prête à partir : réduite sur le téléphone (une photo brute pèse 4 à 8 Mo), JPEG. `null` si illisible ou encore trop lourde. */
async function preparerPhoto(fichier: File): Promise<File | null> {
  let f = await compressImage(fichier, { maxSide: 1280, quality: 0.7, type: 'image/jpeg' })
  if (f.size > POIDS_MAX_PHOTO) f = await compressImage(f, { maxSide: 1000, quality: 0.6, type: 'image/jpeg' })
  if (f.size > POIDS_MAX_PHOTO) return null
  return typePhoto(new Uint8Array(await f.slice(0, 16).arrayBuffer())) ? f : null
}

export default function DemandeDevis({ laveur, objets, accent, voulu = null }: {
  laveur: LaveurDevis
  objets: string[]
  accent: string
  /** « Faire mon devis » depuis une prestation : la catégorie à cocher (`null` = sans catégorie). Un nouvel objet à chaque appui. */
  voulu?: { objet: string | null } | null
}) {
  const t = useT()
  const loc = useLocale()
  const [etape, setEtape] = useState<Etape>(1)
  const [cible, setCible] = useState<HTMLDivElement | null>(null)
  const [objet, setObjet] = useState<string | null>(voulu ? voulu.objet ?? 'Autre' : null)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [preparation, setPreparation] = useState(false)
  const [photoErreur, setPhotoErreur] = useState<string | null>(null)
  const [besoin, setBesoin] = useState('')
  const [adresse, setAdresse] = useState('')
  // Dernière réponse de la vérification de zone, avec l'adresse qu'elle concerne : une adresse modifiée depuis n'est plus vérifiée.
  const [zone, setZone] = useState<{ adresse: string; etat: 'dedans' | 'dehors' | 'panne' } | null>(null)
  const [essai, setEssai] = useState(0)
  const [nom, setNom] = useState('')
  const [email, setEmail] = useState('')
  const [tel, setTel] = useState<Resultat>({ valeur: '', canonique: null, valide: false })
  const [estPro, setEstPro] = useState(false)
  const [entreprise, setEntreprise] = useState('')
  const [siret, setSiret] = useState('')
  const [hp, setHp] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  // Monté seulement dans le navigateur (OngletsReservation) : la lecture au départ ne peut pas contredire le serveur.
  const [envoyee, setEnvoyee] = useState<DemandeEnvoyee | null>(() => voulu ? null : demandeEnvoyee(laveur.id))
  const [vouluVu, setVouluVu] = useState(voulu)
  if (voulu !== vouluVu) {
    setVouluVu(voulu)
    if (voulu) { setObjet(voulu.objet ?? 'Autre'); setEtape(1); setEnvoyee(null) }
  }
  const choixPhotos = useRef<HTMLInputElement>(null)
  const robot = useVerificationRobot()

  // Les aperçus tiennent en mémoire tant qu'on ne les rend pas : on les rend tous en quittant la page.
  const apercus = useRef<Photo[]>([])
  useEffect(() => { apercus.current = photos }, [photos])
  useEffect(() => () => apercus.current.forEach(p => URL.revokeObjectURL(p.apercu)), [])

  const choix = [...new Set([...(objets.length > 0 ? objets : ['Véhicule']), 'Autre'])]
  const nomObjet = (o: string) => (o === 'Autre' || o === 'Véhicule' ? t(o) : o)
  const besoinOk = !!objet && (photos.length > 0 || besoin.trim().length >= 3) && !preparation
  const adresseSaisie = adresse.trim()
  const adresseComplete = adresseSaisie.length > 5
  const etatZone = zone?.adresse === adresseSaisie ? zone.etat : null
  const adresseOk = adresseComplete && etatZone === 'dedans'
  // Le numéro bloque l'envoi : le client doit voir pourquoi, dès le premier chiffre manquant.
  const numeroNu = siret.replace(/[\s.-]/g, '')
  const numeroFaux = estPro && numeroNu !== '' && !lirePro({ entreprise: 'xx', siret }).ok
  const contactOk = nom.trim().length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && tel.valide && (!estPro || lirePro({ entreprise, siret }).ok)

  // Même vérification que la réservation, une fois la saisie posée. Une réponse arrivée trop tard est ignorée.
  useEffect(() => {
    if (!adresseComplete) return
    let perimee = false
    const attente = setTimeout(() => {
      fetch(`/api/zone/check?washer_id=${laveur.id}&address=${encodeURIComponent(adresseSaisie)}`)
        .then(r => { if (!r.ok) throw new Error(); return r.json() as Promise<{ allowed?: boolean }> })
        .then(v => { if (!perimee) setZone({ adresse: adresseSaisie, etat: v.allowed === true ? 'dedans' : 'dehors' }) })
        .catch(() => { if (!perimee) setZone({ adresse: adresseSaisie, etat: 'panne' }) })
    }, 800)
    return () => { perimee = true; clearTimeout(attente) }
  }, [adresseSaisie, adresseComplete, laveur.id, essai])

  function aller(n: Etape) {
    setEtape(n)
    allerALaCarte(`wb-devis-${n}`)
  }

  async function ajouterPhotos(fichiers: File[]) {
    setPhotoErreur(null)
    const place = MAX_PHOTOS - photos.length
    if (fichiers.length > place) setPhotoErreur(t('Six photos au maximum.'))
    setPreparation(true)
    // L'une après l'autre : six photos décodées en même temps font tomber l'onglet sur un téléphone modeste.
    for (const fichier of fichiers.slice(0, place)) {
      const pret = await preparerPhoto(fichier)
      if (!pret) { setPhotoErreur(t('Une photo n’a pas pu être lue. Essayez-en une autre.')); continue }
      setPhotos(liste => [...liste, { id: crypto.randomUUID(), fichier: pret, apercu: URL.createObjectURL(pret) }])
    }
    setPreparation(false)
  }

  function retirerPhoto(p: Photo) {
    URL.revokeObjectURL(p.apercu)
    setPhotos(liste => liste.filter(x => x.id !== p.id))
    setPhotoErreur(null)
  }

  async function envoyer() {
    if (!besoinOk || !adresseOk || !contactOk || !tel.canonique || !objet || envoi) return
    setEnvoi(true)
    setErreur(null)
    try {
      const corps = new FormData()
      const champs = { washer_id: laveur.id, objet, besoin: besoin.trim(), adresse: adresse.trim(), nom: nom.trim(), email: email.trim(), telephone: tel.canonique, ...(estPro ? { entreprise: entreprise.trim(), siret: siret.trim() } : {}), hp, ...await robot.preuves() }
      for (const [cle, valeur] of Object.entries(champs)) corps.append(cle, valeur)
      for (const p of photos) corps.append('photos', p.fichier)
      const res = await fetch('/api/demandes-devis', { method: 'POST', body: corps })
      const json = await res.json().catch(() => null) as { error?: string } | null
      if (!res.ok) throw new Error(json?.error)
      const recap = { resume: resumeBesoin, adresse: adresse.trim(), email: email.trim(), le: new Date().toISOString() }
      retenirDemande(laveur.id, recap)
      setEnvoyee(recap)
      window.scrollTo({ top: 0 })
    } catch (e) {
      setErreur(e instanceof Error && e.message && !(e instanceof TypeError) ? t(e.message) : t('L’envoi n’a pas abouti. Vérifiez votre connexion et réessayez.'))
    } finally {
      robot.apresEnvoi()
      setEnvoi(false)
    }
  }

  const resumeBesoin = [objet ? nomObjet(objet) : null, photos.length > 0 ? (photos.length > 1 ? t('{n} photos', { n: photos.length }) : t('1 photo')) : null].filter(Boolean).join(' · ')

  /** Autre demande, ou même demande avec un e-mail corrigé : ce qui est encore à l'écran reste rempli. */
  function recommencer() {
    retenirDemande(laveur.id, null)
    setEnvoyee(null)
    aller(besoinOk && adresseOk ? 3 : 1)
  }

  if (envoyee) {
    return <div className="wb-booking rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 text-center">
      <Coche />
      <h2 className="text-xl font-bold mb-1" role="status">{t('Demande envoyée !')}</h2>
      <p className="text-slate-500 dark:text-slate-400 text-sm mb-6">{t('{name} regarde votre demande et vous envoie son prix par e-mail.', { name: laveur.name })}</p>
      <dl className="bg-slate-50 dark:bg-slate-800 rounded-xl p-4 text-left space-y-3 text-sm">
        {[[t('Envoyée le'), new Date(envoyee.le).toLocaleString(loc, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })], [t('À laver'), envoyee.resume], [t('Adresse'), envoyee.adresse], [t('Réponse envoyée à'), envoyee.email]].map(([a, b]) =>
          <div key={a} className="flex justify-between gap-3"><dt className="text-slate-500 dark:text-slate-400 shrink-0">{a}</dt><dd className="font-medium text-right min-w-0 break-words">{b}</dd></div>)}
      </dl>
      <p className="mt-5 text-sm text-slate-500 dark:text-slate-400">{t('Une erreur dans votre e-mail, ou autre chose à laver ?')}</p>
      <button type="button" onClick={recommencer} className="mt-1 min-h-11 px-3 text-sm font-semibold underline underline-offset-4">{t('Refaire une demande')}</button>
    </div>
  }

  return <div className="wb-booking flex flex-col gap-2.5" style={{ '--booking-accent': accent } as React.CSSProperties}>
    <SectionCard id="wb-devis-1" numero={1} titre={t('Votre besoin')} etat={etape === 1 ? 'open' : 'done'} resume={resumeBesoin} onModifier={() => aller(1)}>
      <h2 className="wb-booking-title">{t('Que faut-il laver ?')}</h2>
      <div className="wb-booking-chips mb-5" role="group" aria-label={t('Que faut-il laver ?')}>
        {choix.map(o => <button key={o} type="button" aria-pressed={objet === o} onClick={() => setObjet(o)}>{nomObjet(o)}</button>)}
      </div>
      <p className={ETIQUETTE}>{t('Vos photos')} <span className="font-normal text-zinc-500">{t('jusqu’à 6')}</span></p>
      <div className="grid grid-cols-3 gap-2">
        {photos.map((p, i) => <div key={p.id} className="relative aspect-square overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-800">
          {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob), rien à optimiser */}
          <img src={p.apercu} alt={t('Photo {n}', { n: i + 1 })} className="h-full w-full object-cover" />
          <button type="button" aria-label={t('Retirer la photo {n}', { n: i + 1 })} onClick={() => retirerPhoto(p)} className="absolute right-0 top-0 flex h-11 w-11 items-start justify-end p-1.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white"><X size={15} aria-hidden /></span>
          </button>
        </div>)}
        {photos.length < MAX_PHOTOS && <button type="button" disabled={preparation} onClick={() => choixPhotos.current?.click()}
          className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-xs text-zinc-600 dark:text-zinc-400 disabled:opacity-60">
          <ImagePlus size={22} strokeWidth={1.7} aria-hidden />{preparation ? t('Préparation…') : t('Ajouter')}
        </button>}
      </div>
      <input ref={choixPhotos} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-label={t('Ajouter des photos')}
        onChange={e => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length > 0) void ajouterPhotos(f) }} />
      {photoErreur && <p role="alert" className="text-sm text-red-600 mt-2">{photoErreur}</p>}
      <label htmlFor="devis-besoin" className={ETIQUETTE + ' mt-5'}>{t('Expliquez votre besoin')}</label>
      <textarea id="devis-besoin" rows={4} maxLength={BESOIN_MAX} value={besoin} onChange={e => setBesoin(e.target.value)} className={CHAMP}
        placeholder={t(EXEMPLES[objet === null ? 'vehicule' : objetDeCategorie(objet, [])])} />
      <BookingAction target={etape === 1 ? cible : null} accent={accent} disabled={!besoinOk} onClick={() => aller(2)}>
        {!objet ? t('Choisissez ce qu’il faut laver') : preparation ? t('Préparation des photos…') : besoinOk ? t('Continuer') : t('Ajoutez une photo ou une explication')}
      </BookingAction>
    </SectionCard>

    <SectionCard id="wb-devis-2" numero={2} titre={t('Votre adresse')} etat={etape === 2 ? 'open' : etape > 2 ? 'done' : 'locked'} resume={adresse} onModifier={() => aller(2)}>
      <h2 className="wb-booking-title mb-1!">{t('Votre adresse')}</h2>
      <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed mb-5">{t('Le laveur en a besoin pour calculer son prix, déplacement compris.')}</p>
      <label htmlFor="devis-adresse" className={ETIQUETTE}>{t('Adresse du lavage')}</label>
      <AddressAutocomplete id="devis-adresse" value={adresse} onChange={setAdresse} placeholder={t('Numéro, rue, ville')} allowGeolocation className={CHAMP} />
      {adresseComplete && (etatZone === null ? <p role="status" className="text-sm text-zinc-500 mt-3">{t('Vérification de votre adresse…')}</p>
        : etatZone === 'dedans' ? <p className="text-sm text-emerald-700 dark:text-emerald-400 mt-3">{t('● Dans le secteur du laveur')}</p>
        : etatZone === 'dehors' ? <p role="alert" className="text-sm text-red-600 mt-3">{t('Cette adresse est hors de la zone d’intervention de {name}.', { name: laveur.name })}</p>
        : <p role="alert" className="text-sm text-red-600 mt-3">{t('Impossible de vérifier cette adresse. Réessayez.')} <button type="button" className="underline" onClick={() => { setZone(null); setEssai(n => n + 1) }}>{t('Réessayer')}</button></p>)}
      <BookingAction target={etape === 2 ? cible : null} accent={accent} disabled={!adresseOk} onClick={() => aller(3)}>
        {adresseOk ? t('Continuer') : !adresseComplete ? t('Indiquez votre adresse') : etatZone === null ? t('Vérification en cours…') : etatZone === 'dehors' ? t('Adresse hors zone d’intervention') : t('Vérifiez votre adresse')}
      </BookingAction>
    </SectionCard>

    <SectionCard id="wb-devis-3" numero={3} titre={t('Vos coordonnées')} etat={etape === 3 ? 'open' : 'locked'} resume="" onModifier={() => aller(3)}>
      <h2 className="wb-booking-title mb-1!">{t('Vos coordonnées')}</h2>
      <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed mb-5">{t('Pour vous envoyer le devis.')}</p>
      <form className="space-y-5" onSubmit={e => { e.preventDefault(); void envoyer() }}>
        <div><label className={ETIQUETTE} htmlFor="devis-nom">{t('Nom et prénom')}</label>
          <input id="devis-nom" autoComplete="name" maxLength={100} value={nom} onChange={e => setNom(e.target.value)} className={CHAMP} /></div>
        <div><label className={ETIQUETTE} id="devis-telephone-label" htmlFor="devis-telephone">{t('Téléphone')}</label>
          <ChampTelephone id="devis-telephone" variante="public" valeurInitiale={tel.canonique} codeParDefaut={laveur.indicatif_defaut ?? 'FR'} accent={accent} onChange={setTel} /></div>
        <div><label className={ETIQUETTE} htmlFor="devis-email">{t('Email')} <span className="font-normal text-zinc-500">{t('pour recevoir le devis')}</span></label>
          <input id="devis-email" autoComplete="email" type="email" maxLength={200} value={email} onChange={e => setEmail(e.target.value)} className={CHAMP} /></div>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
          <input type="checkbox" checked={estPro} onChange={e => setEstPro(e.target.checked)} className="wb-booking-checkbox" />{t('Je suis un professionnel')}</label>
        {estPro && <>
          <div><label className={ETIQUETTE} htmlFor="devis-entreprise">{t('Nom de l’entreprise')}</label>
            <input id="devis-entreprise" autoComplete="organization" maxLength={120} value={entreprise} onChange={e => setEntreprise(e.target.value)} className={CHAMP} /></div>
          <div><label className={ETIQUETTE} htmlFor="devis-siret">{t('SIRET, n° BCE (Belgique) ou n° IDE (Suisse)')}</label>
            <input id="devis-siret" maxLength={40} value={siret} onChange={e => setSiret(e.target.value)} className={CHAMP} />
            {numeroFaux && <p role="status" className="mt-2 text-sm text-red-600 dark:text-red-400">{/^\d{1,13}$/.test(numeroNu)
              ? t('Numéro incomplet ({length} chiffres : 10 pour un n° BCE, 14 pour un SIRET)', { length: numeroNu.length })
              : t('Ce numéro d’entreprise n’est pas valide.')}</p>}</div>
        </>}
        <div aria-hidden="true" className="absolute w-px h-px overflow-hidden -left-[9999px]"><label>{t('Ne pas remplir ce champ')}
          <input name="wb-confirm-c7f3" tabIndex={-1} autoComplete="off" data-lpignore="true" data-1p-ignore="true" value={hp} onChange={e => setHp(e.target.value)} /></label></div>
        <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true">{t('Envoyer ma demande')}</button>
      </form>
      <p className="mt-5 pt-4 border-t border-zinc-200 dark:border-zinc-700 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
        {t('Votre demande et vos photos sont transmises à {name} pour préparer le devis. Elles sont supprimées au bout de 6 mois.', { name: laveur.name })}
      </p>
      {etape === 3 ? robot.zone : null}
      {erreur && <p role="alert" className="mt-4 p-3 rounded-xl bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300 text-sm">{erreur}</p>}
      <BookingAction target={etape === 3 ? cible : null} accent={accent} disabled={!contactOk || envoi} onClick={() => void envoyer()}>
        {envoi ? t('Envoi en cours…') : contactOk ? t('Envoyer ma demande') : numeroFaux ? t('Vérifiez le numéro d’entreprise') : t('Complétez vos coordonnées')}
      </BookingAction>
    </SectionCard>

    <div className="wb-booking-footer">
      <div className="mb-2"><p className="text-xs text-zinc-500 dark:text-zinc-400">{t('Prix')}</p>
        <p className="text-[28px] leading-tight font-bold tracking-tight">{t('Sur devis')}</p></div>
      <div ref={setCible} />
    </div>
  </div>
}

export function Coche() {
  return <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-900/40 rounded-2xl flex items-center justify-center mx-auto mb-4">
    <svg className="w-8 h-8 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
  </div>
}
