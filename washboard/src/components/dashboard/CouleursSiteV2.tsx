'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Interrupteur } from '@/components/dashboard/PrestationsUiV2'
import { BOUTON, PRESSION, corps, titre } from '@/components/dashboard/FeuilleV2'
import { CLES_COULEURS_SITE, COULEURS_SITE_PAR_DEFAUT, avecDegrade, texteSur, type CleCouleurSite, type CouleursSite } from '@/lib/couleursSite'
import { useT } from '@/components/i18n/I18nProvider'

export type EtatCouleursSite = { couleurs: CouleursSite | null; actives: boolean }

/** « Page par défaut aux couleurs de mon site » (offre Pro) : le laveur colle l'adresse de son site, on en lit les couleurs, il les corrige,
 *  et la page de réservation par défaut les reprend. Hors Pro, la carte reste visible, verrouillée, avec un renvoi vers l'abonnement. */
export default function CouleursSiteV2({ initial, siteInitial, autorise, onChange }: {
  initial: EtatCouleursSite
  siteInitial: string | null
  autorise: boolean
  onChange: (etat: EtatCouleursSite) => void
}) {
  const t = useT()
  const router = useRouter()
  const [etat, setEtat] = useState<EtatCouleursSite>(initial)
  const [brouillon, setBrouillon] = useState<CouleursSite>(initial.couleurs ?? { ...COULEURS_SITE_PAR_DEFAUT, degrade: false })
  const [adresse, setAdresse] = useState(siteInitial ?? '')
  const [lecture, setLecture] = useState(false)
  const [enregistrement, setEnregistrement] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const libelles: Record<CleCouleurSite, string> = {
    fond: t('Fond de la page'), carte: t('Cartes'), principale: t('Couleur principale'), secondaire: t('Couleur secondaire'), texte: t('Texte'),
  }
  const modifie = !etat.couleurs || CLES_COULEURS_SITE.some(c => brouillon[c] !== etat.couleurs![c]) || avecDegrade(brouillon) !== avecDegrade(etat.couleurs)
  // La couleur secondaire ne sert qu'au dégradé : sans lui, la case disparaît.
  const degrade = avecDegrade(brouillon)
  const cles = CLES_COULEURS_SITE.filter(c => degrade || c !== 'secondaire')
  const apercu = degrade ? `linear-gradient(135deg, ${brouillon.principale}, ${brouillon.secondaire})` : brouillon.principale

  async function enregistrer(corpsPatch: { couleurs_site?: CouleursSite | null; couleurs_site_actives?: boolean }): Promise<boolean> {
    setEnregistrement(true); setErreur(null); setInfo(null)
    try {
      const r = await fetch('/api/washer', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpsPatch) })
      const res = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(res.error || t('Impossible d’enregistrer. Réessayez.'))
      const suivant = {
        couleurs: corpsPatch.couleurs_site !== undefined ? corpsPatch.couleurs_site : etat.couleurs,
        actives: corpsPatch.couleurs_site_actives !== undefined ? corpsPatch.couleurs_site_actives : etat.actives,
      }
      setEtat(suivant); onChange(suivant); router.refresh()
      return true
    } catch (e) {
      setErreur(e instanceof Error ? e.message : t('Impossible d’enregistrer. Réessayez.'))
      return false
    } finally {
      setEnregistrement(false)
    }
  }

  async function lireSite() {
    setLecture(true); setErreur(null); setInfo(null)
    try {
      const r = await fetch('/api/washer/couleurs-site', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: adresse }) })
      const res = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(res.error || t('Impossible de lire ce site.'))
      setBrouillon(res.couleurs)
      setInfo(t('Voici les couleurs de votre site. Corrigez-les si besoin, puis enregistrez.'))
    } catch (e) {
      setErreur(e instanceof Error ? e.message : t('Impossible de lire ce site.'))
    } finally {
      setLecture(false)
    }
  }

  async function basculer() {
    if (etat.actives) { await enregistrer({ couleurs_site_actives: false }); return }
    // Première activation : on enregistre les couleurs affichées en même temps, sinon l'option s'allumerait sur rien.
    await enregistrer({ couleurs_site: brouillon, couleurs_site_actives: true })
  }

  const carte = 'rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] px-4 py-3.5'

  if (!autorise) {
    return <section aria-labelledby="couleurs-site-titre" className={`${carte} mt-3`}>
      <h2 id="couleurs-site-titre" className={`text-[15px] ${titre} text-[color:var(--v2-color-encre)]`}>{t('Aux couleurs de mon site')}</h2>
      <p className={`mt-1 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Votre page de réservation reprend le fond, les couleurs et le bouton de votre site. Inclus dans l’offre Pro.')}</p>
      <Link href="/dashboard/abonnement" className={`${BOUTON} mt-3 w-full border border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-encre)]`} style={PRESSION}>{t('Découvrir l’offre Pro')}</Link>
    </section>
  }

  return <section aria-labelledby="couleurs-site-titre" className={`${carte} @container mt-3`}>
    <h2 id="couleurs-site-titre" className={`text-[15px] ${titre} text-[color:var(--v2-color-encre)]`}>{t('Aux couleurs de mon site')}</h2>
    <div className="mt-1 flex items-center justify-between gap-3">
      <span className={`text-[14.5px] ${corps} text-[color:var(--v2-color-encre)]`}>{t('Reprendre les couleurs de mon site')}</span>
      <Interrupteur actif={etat.actives} enCours={enregistrement} libelle={t('Reprendre les couleurs de mon site')} onClick={basculer} />
    </div>
    <p className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>
      {t('Collez l’adresse de votre site : on lit ses couleurs pour que votre page de réservation soit dans le même style.')}
    </p>

    <div className="mt-3 flex flex-col gap-2 @xs:flex-row">
      <input
        type="url" inputMode="url" value={adresse} onChange={e => setAdresse(e.target.value)} placeholder="https://monsite.fr" aria-label={t('Adresse de votre site')}
        className="min-w-0 flex-1 rounded-xl border border-[color:var(--v2-filet-fort)] bg-transparent px-3 py-2.5 text-[16px] text-[color:var(--v2-color-encre)]"
      />
      <button type="button" onClick={lireSite} disabled={lecture || !adresse.trim()} className={`${BOUTON} shrink-0 border border-[color:var(--v2-filet-fort)] px-4 text-[color:var(--v2-color-encre)] disabled:opacity-50`} style={PRESSION}>
        {lecture ? t('Lecture…') : t('Lire les couleurs')}
      </button>
    </div>

    {lecture && <p role="status" className={`mt-2 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('On ouvre votre site comme un visiteur : comptez une quinzaine de secondes.')}</p>}

    <ul className="mt-3 grid grid-cols-1 gap-2 @sm:grid-cols-2">
      {cles.map(cle => (
        <li key={cle}>
          <label className="flex items-center gap-2.5 rounded-xl border border-[color:var(--v2-filet)] px-3 py-2">
            <input type="color" value={brouillon[cle]} onChange={e => setBrouillon(b => ({ ...b, [cle]: e.target.value }))} className="h-8 w-8 shrink-0 cursor-pointer rounded-md border-0 bg-transparent p-0" aria-label={libelles[cle]} />
            <span className={`min-w-0 text-[13.5px] leading-tight ${corps} text-[color:var(--v2-color-encre)]`}>{libelles[cle]}</span>
          </label>
        </li>
      ))}
    </ul>

    <p className={`mt-1.5 text-[11.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Une couleur n’est pas la bonne ? Touchez-la pour la corriger.')}</p>

    <div className="mt-3 flex items-center justify-between gap-3">
      <span className={`text-[14px] ${corps} text-[color:var(--v2-color-encre)]`}>{t('Bouton en dégradé')}</span>
      <Interrupteur actif={degrade} enCours={false} libelle={t('Bouton en dégradé')} onClick={() => setBrouillon(b => ({ ...b, degrade: !avecDegrade(b) }))} />
    </div>

    {/* Le bouton tel que les clients le verront : la couleur exacte du site, le texte en blanc ou en noir selon ce qui se lit. */}
    <div className="mt-3 flex h-11 items-center justify-center rounded-xl text-[14px] font-semibold" style={{ background: apercu, color: texteSur(degrade ? [brouillon.principale, brouillon.secondaire] : [brouillon.principale]) }} aria-hidden>
      {t('Réserver')}
    </div>

    <button
      type="button" disabled={enregistrement || !modifie} onClick={() => enregistrer({ couleurs_site: brouillon })}
      className={`${BOUTON} mt-3 w-full text-white disabled:opacity-50`} style={{ background: 'var(--v2-color-accent)', ...PRESSION }}
    >
      {enregistrement ? t('Enregistrement…') : t('Enregistrer ces couleurs')}
    </button>
    {info && <p role="status" className={`mt-2 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{info}</p>}
    {erreur && <p role="alert" className={`mt-2 text-[13px] ${corps} text-[color:var(--v2-color-rouge)]`}>{erreur}</p>}
    {!etat.actives && etat.couleurs && <p className={`mt-2 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Vos couleurs sont enregistrées mais pas appliquées : allumez l’interrupteur.')}</p>}
  </section>
}
