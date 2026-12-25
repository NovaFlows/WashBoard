'use client'

import { useState, type InputHTMLAttributes } from 'react'
import { Download } from 'lucide-react'
import { LIBELLE_RYTHME, euros, lirePro, papierPourPro, type InfosPro, type OffreAbonnement, type Rythme } from '@/lib/contrats'
import { saisieDe } from '@/lib/dateUtils'
import { useLocale, useT } from '@/components/i18n/I18nProvider'
import AddressAutocomplete from '@/components/ui/AddressAutocomplete'
import { Coche } from '@/components/booking/DemandeDevis'
import LireEtSigner, { CARTE_CLIENT } from './LireEtSigner'
import '@/components/booking/booking.css'

/** « Votre abonnement » : le client choisit son rythme, lit le contrat et le signe. */
export default function SignerAbonnement({ id, jeton, accent, fuseau, nom, prestation, plein, offres, proInitial = null }: {
  id: string; jeton: string; accent: string; fuseau: string; nom: string; prestation: string; plein: number; offres: OffreAbonnement[]
  /** Ce que le client a déjà dit en réservant. */
  proInitial?: InfosPro | null
}) {
  const t = useT()
  const loc = useLocale()
  const [rythme, setRythme] = useState<Rythme>((offres.find(o => o.rythme === 'mois') ?? offres[0]).rythme)
  const [mois, setMois] = useState<number | null>(null)
  const [estPro, setEstPro] = useState(!!proInitial)
  const [infos, setInfos] = useState<InfosPro>(proInitial ?? { entreprise: '', siret: '', facturation: '', fonction: '' })
  // Une réservation d'entreprise porte souvent le nom de la société : c'est une personne qui signe.
  const [signataire, setSignataire] = useState(nom)
  const [lecture, setLecture] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [lien, setLien] = useState<string | null>(null)
  const offre = offres.find(o => o.rythme === rythme) ?? offres[0]
  // Une durée absente du nouveau rythme retombe sur « sans date de fin », jamais sur une durée qu'il n'a pas choisie.
  const duree = offre.durees.find(d => d.mois === mois) ?? offre.durees.find(d => d.mois === null)!
  const dates = offre.dates.filter(d => !duree.fin || saisieDe(new Date(d), fuseau).date <= duree.fin)
  const fin = duree.fin && new Date(`${duree.fin}T12:00:00Z`).toLocaleDateString(loc, { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })
  const jour = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString(loc, { timeZone: fuseau, ...o })
  const heure = new Date(offre.dates[0]).toLocaleTimeString(loc, { timeZone: fuseau, hour: '2-digit', minute: '2-digit' })

  const lu = estPro ? lirePro(infos) : null
  const pro = lu?.ok ? lu.pro : null
  const papier = pro ? papierPourPro(offre.papier, duree.articlesPro, pro, signataire.trim()) : { ...offre.papier, articles: duree.articles }

  function lire() {
    const probleme = lu && !lu.ok ? lu.erreur : pro && signataire.trim().length < 2 ? 'Indiquez le nom de la personne qui signe.' : null
    setErreur(probleme && t(probleme))
    if (probleme) return
    setLecture(true)
    window.scrollTo({ top: 0 })
  }

  async function signer(s: { signature: string; accord: true }) {
    setEnvoi(true)
    setErreur(null)
    try {
      const res = await fetch(`/api/abonnement/${id}?j=${encodeURIComponent(jeton)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rythme, mois: duree.mois, prix: offre.prix, signature: s.signature, accord: s.accord, pro, ...(pro ? { nom: signataire.trim() } : {}) }) })
      const json = await res.json().catch(() => null) as { error?: string; lien?: string } | null
      if (!res.ok || !json?.lien) throw new Error(json?.error)
      setLien(json.lien)
      window.scrollTo({ top: 0 })
    } catch (e) {
      setErreur(e instanceof Error && e.message && !(e instanceof TypeError) ? t(e.message) : t('L’envoi n’a pas abouti. Vérifiez votre connexion et réessayez.'))
    } finally {
      setEnvoi(false)
    }
  }

  if (lien) {
    const [adresse, jetonContrat] = lien.split('?')
    const lignes = [
      ...(pro ? [[t('Entreprise'), pro.entreprise]] : []),
      [t('Prestation'), `${prestation}, ${euros(offre.prix)}`], [t('Rythme'), t(LIBELLE_RYTHME[rythme])],
      [t('Prochain lavage'), `${jour(offre.dates[0], { weekday: 'long', day: 'numeric', month: 'long' })}, ${heure}`],
      ...(dates.length > 1 ? [[t('Puis'), dates.slice(1).map(d => jour(d, { day: 'numeric', month: 'long' })).join(', ')]] : []),
      ...(fin ? [[t('Jusqu’au'), fin]] : []),
    ]
    return <div className={`wb-booking text-center ${CARTE_CLIENT}`}>
      <Coche />
      <h2 className="mb-1 text-xl font-bold" role="status">{t('Abonnement signé !')}</h2>
      <p className="mb-6 text-sm text-slate-500 dark:text-slate-400">{t('Votre contrat vous est envoyé par e-mail.')}</p>
      <dl className="mb-5 space-y-3 rounded-xl bg-slate-50 p-4 text-left text-sm dark:bg-slate-800">
        {lignes.map(([a, b]) => <div key={a} className="flex justify-between gap-3"><dt className="shrink-0 text-slate-500 dark:text-slate-400">{a}</dt><dd className="text-right font-medium">{b}</dd></div>)}
      </dl>
      <a href={`/api/contrats/${adresse.split('/').pop()}/pdf?${jetonContrat}`} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-semibold text-white dark:bg-slate-100 dark:text-slate-900"><Download size={16} aria-hidden />{t('Télécharger mon contrat')}</a>
      <a href={lien} className="mt-2 flex min-h-12 w-full items-center justify-center rounded-xl border border-zinc-300 text-sm font-semibold dark:border-zinc-700">{t('Gérer mon abonnement')}</a>
      <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">{t('Vous pouvez arrêter à tout moment, depuis le lien dans l’e-mail.')}</p>
    </div>
  }

  if (lecture) return <div className="wb-booking flex flex-col gap-2.5">
    <button type="button" onClick={() => { setLecture(false); setErreur(null) }} className="min-h-11 self-start px-1 text-sm underline underline-offset-2">{t('Changer de rythme ou de durée')}</button>
    <LireEtSigner papier={papier} nom={pro ? signataire.trim() : nom} bouton={t('Signer mon abonnement')} accent={accent} envoi={envoi} erreur={erreur} onSigner={s => void signer(s)} />
  </div>

  const champ = (cle: keyof InfosPro, libelle: string, props: InputHTMLAttributes<HTMLInputElement>, facultatif = false) => <div>
    <label className="mb-1.5 block text-sm font-medium" htmlFor={`abo-${cle}`}>{libelle} {facultatif && <span className="font-normal text-zinc-500">{t('facultatif')}</span>}</label>
    <input id={`abo-${cle}`} value={infos[cle]} onChange={e => { setInfos(i => ({ ...i, [cle]: e.target.value })); setErreur(null) }}
      className="h-12 w-full rounded-xl border border-zinc-300 bg-transparent px-3 text-base dark:border-zinc-700" {...props} />
  </div>

  return <div className="wb-booking flex flex-col gap-2.5">
    <section className={CARTE_CLIENT}>
      <h2 className="wb-booking-title mb-1!">{t('Votre abonnement')}</h2>
      <p className="mb-5 text-sm text-zinc-500 dark:text-zinc-400">{prestation}</p>
      <div role="radiogroup" aria-label={t('Rythme')} className="space-y-2.5">{offres.map(o => {
        const choisi = o.rythme === rythme
        return <button key={o.rythme} type="button" role="radio" aria-checked={choisi} onClick={() => setRythme(o.rythme)}
          className="flex min-h-[60px] w-full items-center gap-3 rounded-xl border-2 border-zinc-200 px-4 text-left dark:border-zinc-700"
          style={choisi ? { borderColor: accent, background: `color-mix(in srgb, ${accent} 12%, transparent)` } : undefined}>
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-zinc-400" style={choisi ? { borderColor: accent } : undefined}>{choisi && <span className="h-2.5 w-2.5 rounded-full" style={{ background: accent }} />}</span>
          <span className="flex-1 text-[15px] font-semibold">{t(LIBELLE_RYTHME[o.rythme])}</span>
          <span className="text-right">{o.prix < plein && <s className="mr-2 text-sm text-zinc-400">{euros(plein)}</s>}<b className="text-[15px]">{euros(o.prix)}</b></span>
        </button>
      })}</div>
      <p id="abo-duree" className="mt-5 mb-2 text-sm font-medium">{t('Pendant combien de temps ?')}</p>
      <div role="radiogroup" aria-labelledby="abo-duree" className="grid grid-cols-2 gap-2">{offre.durees.map(d => {
        const choisi = d.mois === duree.mois
        return <button key={d.mois ?? 'sans'} type="button" role="radio" aria-checked={choisi} onClick={() => setMois(d.mois)}
          className="min-h-12 rounded-xl border-2 border-zinc-200 px-2 text-sm font-semibold dark:border-zinc-700"
          style={choisi ? { borderColor: accent, background: `color-mix(in srgb, ${accent} 12%, transparent)` } : undefined}>{d.mois ? t('{n} mois', { n: d.mois }) : t('Sans date de fin')}</button>
      })}</div>
      <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">{fin ? t('Jusqu’au {date}. Vous pouvez arrêter avant, quand vous voulez.', { date: fin }) : t('Vous arrêtez quand vous voulez.')}</p>
      <p className="mt-5 mb-2 text-sm font-medium">{t('Vos prochains lavages')}</p>
      <div className="grid grid-cols-3 gap-2">{dates.map(d => <div key={d} className="rounded-xl bg-zinc-100 py-2.5 text-center dark:bg-zinc-800">
        <p className="text-xl font-bold leading-none">{jour(d, { day: 'numeric' })}</p><p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{jour(d, { month: 'long' })}</p>
      </div>)}</div>
      <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">{t('Le {jour} à {heure}. Vous pourrez déplacer chaque date.', { jour: jour(offre.dates[0], { weekday: 'long' }), heure })}</p>
    </section>
    <section className={CARTE_CLIENT}>
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <input type="checkbox" checked={estPro} onChange={e => { setEstPro(e.target.checked); setErreur(null) }} className="wb-booking-checkbox h-5 w-5 shrink-0" style={{ accentColor: accent }} />
        <span><span className="block text-[15px] font-semibold">{t('Je suis un professionnel')}</span>
          <span className="block text-xs text-zinc-500 dark:text-zinc-400">{t('Le contrat est fait au nom de votre entreprise.')}</span></span>
      </label>
      {estPro && <div className="mt-4 space-y-4">
        {champ('entreprise', t('Nom de l’entreprise'), { maxLength: 120, autoComplete: 'organization' })}
        {champ('siret', t('SIRET, n° BCE (Belgique) ou n° IDE (Suisse)'), { maxLength: 40, autoComplete: 'off' })}
        <div>
          <label className="mb-1.5 block text-sm font-medium" htmlFor="abo-facturation">{t('Adresse de facturation')} <span className="font-normal text-zinc-500">{t('facultatif')}</span></label>
          <AddressAutocomplete id="abo-facturation" value={infos.facturation} onChange={v => { setInfos(i => ({ ...i, facturation: v.slice(0, 300) })); setErreur(null) }}
            placeholder={t('Adresse du lavage si vide')} className="h-12 w-full rounded-xl border border-zinc-300 bg-transparent px-3 text-base dark:border-zinc-700" />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium" htmlFor="abo-signataire">{t('Nom de la personne qui signe')}</label>
          <input id="abo-signataire" value={signataire} onChange={e => { setSignataire(e.target.value); setErreur(null) }} maxLength={120} autoComplete="name"
            className="h-12 w-full rounded-xl border border-zinc-300 bg-transparent px-3 text-base dark:border-zinc-700" />
        </div>
        {champ('fonction', t('Votre fonction'), { maxLength: 80, autoComplete: 'organization-title', placeholder: t('Ex. gérant, responsable du parc') }, true)}
      </div>}
    </section>
    {erreur && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{erreur}</p>}
    <div className="wb-booking-footer">
      <div className="mb-2"><p className="text-xs text-zinc-500 dark:text-zinc-400">{t('Par lavage, à régler sur place')}</p><p className="text-[28px] font-bold leading-tight tracking-tight">{euros(offre.prix)}</p></div>
      <button type="button" className="wb-booking-continue" style={{ backgroundColor: accent }} onClick={lire}>{t('Lire et signer le contrat')}</button>
    </div>
  </div>
}
