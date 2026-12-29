'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Check, ChevronRight, Globe } from 'lucide-react'
import ConnexionsAssistants from '@/components/ia/ConnexionsAssistants'
import FeuilleGoogleAgendaV2 from '@/components/dashboard/FeuilleGoogleAgendaV2'
import FeuillePixelV2 from '@/components/dashboard/FeuillePixelV2'
import { BOUTON, PRESSION, corps, corpsFort, puce, titre } from '@/components/dashboard/FeuilleV2'
import ListeReglagesV2, { type ReglagesListeProps } from '@/components/dashboard/ListeReglagesV2'
import RetourV2 from '@/components/dashboard/RetourV2'
import { useLocale, useT } from '@/components/i18n/I18nProvider'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import { enregistrerApparence, enregistrerCleMeta } from '@/lib/apparenceApi'
import type { ConnexionIA } from '@/lib/ia/services'
import { FAMILLES, OUTILS, estOutilGuide, outilsBranches, recoitDesDemandes, type Outil, type OutilId } from '@/lib/mesOutils'
import FeuilleReseau from './FeuilleReseau'
import LogoOutil from './LogoOutil'

// « Mes outils » : la vitrine de tout ce qui se branche sur WashBoard. Une ligne par outil ; ce qui demande plus que quelques étapes a sa page.

export type EtatMesOutils = {
  googleAgenda: boolean
  pixel: string | null
  conversions: 'ok' | 'a_refaire' | null
  connexions: ConnexionIA[]
  adresseMcp: string
  adresseAlerte: string | null
  /** L'adresse qui reçoit les demandes de pub existe. */
  reception: boolean
  derniereDemande: string | null
}

const GRIS = 'text-[color:var(--v2-color-gris)]'
const EMAIL_CONTACT = 'contact@washboard.fr'

export default function MesOutilsV2({ etat, slug, liste }: { etat: EtatMesOutils; slug: string; liste: ReglagesListeProps }) {
  const t = useT()
  const loc = useLocale()
  const router = useRouter()
  const grandEcran = useGrandEcran()
  const [ouvert, setOuvert] = useState<OutilId | null>(null)
  const [seulementBranches, setSeulementBranches] = useState(false)
  const branches = outilsBranches({ googleAgenda: etat.googleAgenda, assistants: etat.connexions.map(c => c.service), pixel: !!etat.pixel, adresseAlerte: etat.adresseAlerte })
  const fermer = () => setOuvert(null)

  function ligne(o: Outil) {
    const branche = branches.includes(o.id)
    const reseau = o.famille === 'reseaux'
    const dedans = <>
      <LogoOutil id={o.id} />
      <span className="min-w-0 flex-1">
        <span className={`block text-[15.5px] leading-tight ${corpsFort}`}>{t(o.nom)}</span>
        <span className={`mt-0.5 block text-[13px] leading-snug ${corps} ${GRIS}`}>{t(o.detail)}</span>
      </span>
      {branche ? <span className={`flex shrink-0 items-center gap-1 text-[13.5px] ${corpsFort} text-[color:var(--v2-color-vert)] dark:text-emerald-400`}><Check size={16} strokeWidth={2.4} aria-hidden />{t('Branché')}</span>
        : estOutilGuide(o.id) && recoitDesDemandes(o.id) && etat.reception ? <ChevronRight size={18} className={`shrink-0 ${GRIS}`} aria-hidden />
          : <span className={`flex h-9 shrink-0 items-center rounded-[var(--v2-radius-bouton)] border border-[color:var(--v2-filet-fort)] px-3 text-[13.5px] ${corpsFort} text-[color:var(--v2-color-accent)]`}>{reseau ? t('Mon lien') : t('Brancher')}</span>}
    </>
    const classe = `flex min-h-[72px] w-full items-center gap-3 px-3.5 py-3 text-left ${grandEcran ? 'h-full rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)]' : ''}`
    const vivant = `${classe} transition-colors active:bg-[color:var(--v2-filet)] ${grandEcran ? 'hover:border-[color:var(--v2-filet-fort)]' : ''}`
    return <li key={o.id}>
      {estOutilGuide(o.id) ? <Link href={`/dashboard/parametres/outils/${o.id}`} className={vivant}>{dedans}</Link>
        : <button type="button" onClick={() => setOuvert(o.id)} className={vivant}>{dedans}</button>}
    </li>
  }

  const contenu = <div className={grandEcran ? 'text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]' : 'max-w-3xl mx-auto -mx-3 sm:-mx-4 -mt-6 px-3 sm:px-4 pt-3 pb-6 bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]'}>
    <div className="flex items-center gap-1 pb-3">
      <RetourV2 href="/dashboard/parametres" hrefBureau="/dashboard/parametres/compte#outils" label={t('Mon compte')} ariaLabel={t('Retour à Plus')} />
      <div className="min-w-0 flex-1">
        <h1 className={`text-[24px] leading-none ${titre}`}>{t('Mes outils')}</h1>
        <p className={`mt-1.5 text-[13px] ${corps} ${GRIS}`}>{t('Branchez ce que vous utilisez déjà. Rien n’est obligatoire.')}</p>
      </div>
    </div>

    <div role="group" aria-label={t('Filtrer les outils')} className="flex gap-2">
      <button type="button" aria-pressed={!seulementBranches} onClick={() => setSeulementBranches(false)} className={puce(!seulementBranches)}>{t('Tous')}</button>
      <button type="button" aria-pressed={seulementBranches} onClick={() => setSeulementBranches(true)} className={puce(seulementBranches)}>{t('Branchés')} · {branches.length}</button>
    </div>

    {seulementBranches && branches.length === 0 && <p className={`mt-6 text-[14.5px] ${corps} ${GRIS}`}>{t('Aucun outil branché pour l’instant.')}</p>}

    {/* Un service facturé, fait par l'équipe : on le demande, il ne se branche pas tout seul. Pas de prix à l'écran (Alexandre, 2026-12-29). */}
    {!seulementBranches && <section aria-labelledby="outils-site" className="mt-6">
      <h2 id="outils-site" className={`mb-2.5 text-[17px] leading-tight ${titre}`}>{t('Mon site')}</h2>
      <div className={`rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-3.5 ${grandEcran ? 'flex items-center gap-5' : ''}`}>
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[color:var(--v2-filet)]"><Globe size={22} strokeWidth={1.8} /></span>
          <div className="min-w-0 flex-1">
            <p className={`text-[15.5px] leading-tight ${corpsFort}`}>{t('WashBoard dans votre site')}</p>
            <p className={`mt-1 text-[13.5px] leading-snug ${corps}`}>{t('Vos clients réservent directement sur votre site, sans le quitter. On s’occupe de l’installation.')}</p>
            <p className={`mt-1.5 text-[12.5px] leading-snug ${corps} ${GRIS}`}>{t('Ce service est facturé. N’hésitez pas à nous contacter par le support ou par e-mail : {email}', { email: EMAIL_CONTACT })}</p>
          </div>
        </div>
        <div className={`flex gap-2 ${grandEcran ? 'shrink-0' : 'mt-3.5'}`}>
          <Link href="/dashboard/assistance" className={`${BOUTON} flex-1 whitespace-nowrap px-4 text-white`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}>{t('Support')}</Link>
          <a href={`mailto:${EMAIL_CONTACT}?subject=${encodeURIComponent(t('WashBoard dans mon site'))}`} className={`${BOUTON} flex-1 whitespace-nowrap border border-[color:var(--v2-filet-fort)] px-4`} style={PRESSION}>{t('E-mail')}</a>
        </div>
      </div>
    </section>}

    {FAMILLES.map(f => {
      const outils = OUTILS.filter(o => o.famille === f.cle && (!seulementBranches || branches.includes(o.id)))
      if (!outils.length) return null
      return <section key={f.cle} aria-labelledby={`outils-${f.cle}`} className="mt-6">
        <h2 id={`outils-${f.cle}`} className={`text-[17px] leading-tight ${titre}`}>{t(f.titre)}</h2>
        <p className={`mb-2.5 mt-1 text-[13px] leading-snug ${corps} ${GRIS}`}>{t(f.detail)}</p>
        <ul className={grandEcran ? `grid grid-cols-2 gap-2.5 ${outils.length === 4 ? '' : 'xl:grid-cols-3'}` : 'divide-y divide-[color:var(--v2-filet)] overflow-hidden rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)]'}>
          {outils.map(ligne)}
        </ul>
        {f.cle === 'pubs' && !seulementBranches && <p className={`mt-2.5 text-[13px] leading-snug ${corps} ${GRIS}`}>
          {etat.derniereDemande
            ? <span role="status" className="flex items-start gap-2 text-[color:var(--v2-color-encre)]"><span className="mt-[6px] h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: 'var(--v2-color-vert)' }} aria-hidden />{t('Vos demandes de pub arrivent bien. La dernière date du {date}.', { date: new Date(etat.derniereDemande).toLocaleString(loc, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) })}</span>
            : t('Votre pub envoie déjà vers votre page WashBoard ? Vous n’avez rien à brancher.')}
        </p>}
      </section>
    })}

    <p className={`mt-7 text-[14px] ${corps} ${GRIS}`}>{t('Il manque un outil ?')} <Link href="/dashboard/assistance" className={`inline-flex min-h-11 items-center ${corpsFort} text-[color:var(--v2-color-encre)] underline decoration-[color:var(--v2-filet-fort)] underline-offset-4`}>{t('Dites-nous lequel')}</Link></p>

    {ouvert === 'google-agenda' && <FeuilleGoogleAgendaV2 connecte={etat.googleAgenda} issue={null} onClose={fermer} />}
    {ouvert === 'pixel' && <FeuillePixelV2
      pixel={etat.pixel} conversions={etat.conversions} onClose={fermer}
      onEnregistrer={async valeur => { const r = await enregistrerApparence({ meta_pixel_id: valeur }); if (!r.ok) return r.message; router.refresh(); return null }}
      onEnregistrerCle={async cle => { const r = await enregistrerCleMeta(cle); if (!r.ok) return r.message; router.refresh(); return null }} />}
    {(ouvert === 'claude' || ouvert === 'chatgpt') && <ConnexionsAssistants feuilleSeule adresse={etat.adresseMcp} connexions={etat.connexions} ouvert={ouvert} onOuvrir={s => setOuvert(s === 'gemini' ? null : s)} />}
    {(ouvert === 'instagram' || ouvert === 'tiktok' || ouvert === 'facebook' || ouvert === 'google') && <FeuilleReseau reseau={ouvert} slug={slug} onClose={fermer} />}
  </div>

  if (!grandEcran) return contenu
  return <div className="flex flex-col gap-5">
    <div className="w-full"><ListeReglagesV2 {...liste} selection="outils" /></div>
    <div className="min-w-0 flex-1">{contenu}</div>
  </div>
}
