'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Lock } from 'lucide-react'
import type { useApparenceV2 } from '@/hooks/useApparenceV2'
import { useOffre } from '@/components/dashboard/OffreContext'
import { CartePlus, LigneCarte } from '@/components/dashboard/plus/CartePlus'
import { ANNEAU_CHOIX, EtatEnvoi, enCoursEnvoi } from '@/components/dashboard/ApparenceUiV2'
import { Constat } from '@/components/dashboard/PrestationsUiV2'
import { BG_THEME_PRESETS, OVERLAY, PALETTE, getBgStyle, type BgThemePreset } from '@/lib/themes'
import {
  COULEUR_PAR_DEFAUT, LIBELLE_FOND_ORIGINAL, LIBELLE_FOND_PHOTO, MESSAGE_LONGUEUR_CONSEILLEE, MESSAGE_PAR_DEFAUT,
  contrasteInsuffisant, estHorsNuancier, estPhotoPerso, messageNormalise, messageTropLong, miniaturePhoto,
} from '@/lib/apparence'
import { requiredPlanLabel, type Feature } from '@/lib/plan'
import { useT } from '@/components/i18n/I18nProvider'
import { corps, corpsFort } from '@/components/dashboard/typographieV2'

// « Apparence » de Plus sur ordinateur (étape 2 de la piste H, 2026-12-27, maquette validée par
// Yanis) : l'éditeur à gauche, en cartes (Logo, Couleur, Fond, Message, Avis et liens), et
// l'aperçu en direct à droite, de même largeur, qui reste à l'écran quand on fait défiler.
// Couleur, fond et message se règlent dans la carte même ; le logo (détourage, retouches), la
// note Google, le site et le pixel gardent leur fenêtre (déjà complète) — `onOuvrir`.
// Mêmes écritures que le téléphone (`useApparenceV2`) : rien n'est dupliqué côté serveur.
// Mêmes verrous d'offre que les feuilles (`page_personnalisee` pour la couleur et le fond).

type Apparence = ReturnType<typeof useApparenceV2>
export type FeuilleApparence = 'logo' | 'couleur' | 'fond' | 'message' | 'site' | 'avisGoogle' | 'pixel'

type Props = {
  nom: string
  h: Apparence
  /** `custom` : fond et message personnalisés ; `default` : page standard (logo et couleur seuls). */
  pageMode: 'default' | 'custom'
  /** Choix du mode de page et couleurs du site (composants existants, posés en haut). */
  enTete: React.ReactNode
  apercu: React.ReactNode
  onOuvrir: (f: FeuilleApparence) => void
  onRetirerLogo: () => void
  onChoisirPhoto: () => void
  onRetirerPhoto: () => void
}

/** Contenu réservé à une offre : flouté, inerte, avec le lien vers l'abonnement (comme `Feuille`). */
function Verrou({ fonction, children }: { fonction: Feature; children: React.ReactNode }) {
  const t = useT()
  const { peut } = useOffre()
  if (peut(fonction)) return <>{children}</>
  return (
    <div className="relative">
      <div inert className="select-none [&_button]:blur-[3px] [&_p]:blur-[2px]">{children}</div>
      <div className="absolute inset-0 flex items-center justify-center">
        <Link href="/dashboard/abonnement" className={`inline-flex items-center gap-2 rounded-full border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-4 py-2.5 text-[13.5px] shadow-lg ${corpsFort}`}>
          <Lock size={14} strokeWidth={2.4} aria-hidden />
          {t('Inclus dans l’offre')} {requiredPlanLabel(fonction)}
        </Link>
      </div>
    </div>
  )
}

const visuelPreset = (p: BgThemePreset): React.CSSProperties =>
  p.photo
    ? { backgroundImage: `linear-gradient(${OVERLAY},${OVERLAY}), url(${miniaturePhoto(p.photo)})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : { background: p.gradient }

function TuileFond({ nom, sous, choisi, onClick, visuel, disabled, children }: {
  nom: string; sous: string; choisi: boolean; onClick: () => void; visuel?: React.CSSProperties; disabled?: boolean; children?: React.ReactNode
}) {
  return (
    <button type="button" aria-pressed={choisi} onClick={onClick} disabled={disabled} className="flex min-w-0 flex-col gap-1.5 text-left disabled:opacity-60">
      <span
        className="relative flex aspect-[4/3] w-full items-center justify-center rounded-[12px] bg-[color:var(--v2-filet)] text-[color:var(--v2-color-gris)]"
        style={{ ...visuel, boxShadow: choisi ? ANNEAU_CHOIX : 'inset 0 0 0 1px var(--v2-filet-fort)' }}
      >
        {children}
      </span>
      <span className="min-w-0">
        <span className={`block truncate text-[13px] ${choisi ? corpsFort : corps}`}>{nom}</span>
        <span className={`block truncate text-[11.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{sous}</span>
      </span>
    </button>
  )
}

export default function ApparenceBureauV2({ nom, h, pageMode, enTete, apercu, onOuvrir, onRetirerLogo, onChoisirPhoto, onRetirerPhoto }: Props) {
  const t = useT()
  const personnalisee = pageMode === 'custom'

  // Couleur : la pastille touchée s'allume tout de suite, l'écriture suit.
  const couleurAffichee = h.couleurEnAttente ?? h.couleur ?? COULEUR_PAR_DEFAUT
  const tuilesCouleur = h.couleur && estHorsNuancier(h.couleur) ? [...PALETTE, h.couleur] : PALETTE

  // Fond : `undefined` = rien en cours ; `null` = Original.
  const fondCourant = h.fondEnAttente === undefined ? h.fond : h.fondEnAttente
  const original = getBgStyle(fondCourant) === null
  const photoActive = estPhotoPerso(h.fond)
  const photoOccupee = enCoursEnvoi(h.fondPhoto)

  // Message : brouillon local, enregistré au bouton.
  const [message, setMessage] = useState(h.message ?? '')
  const [messageEnCours, setMessageEnCours] = useState(false)
  const [messageRetour, setMessageRetour] = useState<{ ok: boolean; texte: string } | null>(null)
  const messageModifie = messageNormalise(message) !== h.message
  async function enregistrerMessage(e: React.FormEvent) {
    e.preventDefault()
    if (messageEnCours || !messageModifie) return
    setMessageEnCours(true)
    setMessageRetour(null)
    const erreur = await h.enregistrerMessage(message)
    setMessageEnCours(false)
    setMessageRetour(erreur ? { ok: false, texte: erreur } : { ok: true, texte: t('Enregistré.') })
  }

  const enCoursLogo = h.logo.phase === 'detourage' || h.logo.phase === 'envoi'

  return (
    <div className="mt-5 grid grid-cols-2 items-start gap-6">
      <div className="min-w-0 space-y-5">
        {enTete}

        <CartePlus empile id="logo" titre={t('Logo')} sousTitre={t('Il s’affiche en haut de votre page.')}>
          <div className="flex items-center gap-4">
            {h.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- adresse Supabase, comme la vraie page
              <img src={h.logoUrl} alt={t('Votre logo')} className="h-16 w-16 shrink-0 rounded-[14px] border border-[color:var(--v2-filet)] object-contain p-1" />
            ) : (
              <span aria-hidden className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-[14px] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-filet)] text-[24px] ${corpsFort} text-[color:var(--v2-color-gris)]`}>
                {nom.charAt(0).toUpperCase()}
              </span>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => onOuvrir('logo')} disabled={enCoursLogo} className={`h-10 rounded-[11px] px-3.5 text-[13.5px] ${corpsFort} text-white disabled:opacity-60`} style={{ background: 'var(--v2-color-accent)' }}>
                {h.logoUrl ? t('Changer le logo') : t('Ajouter mon logo')}
              </button>
              {h.logoUrl && (
                <button type="button" onClick={onRetirerLogo} disabled={enCoursLogo} className={`h-10 rounded-[11px] px-3 text-[13.5px] ${corpsFort} text-[color:var(--v2-color-rouge)] hover:bg-[color:var(--v2-filet)] disabled:opacity-60`}>
                  {t('Retirer')}
                </button>
              )}
            </div>
          </div>
          {!h.logoUrl && <p className={`mt-3 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Pas encore : votre initiale s’affiche')}</p>}
          <div className="mt-3" aria-live="polite"><EtatEnvoi etat={h.logo} /></div>
        </CartePlus>

        <CartePlus empile id="couleur" titre={t('Couleur de ma marque')} sousTitre={t('Elle colore les boutons, la barre des étapes et les choix cochés.')}>
          <Verrou fonction="page_personnalisee">
            <div role="group" aria-label={t('Couleurs proposées')} className="grid grid-cols-[repeat(auto-fill,38px)] gap-2.5">
              {tuilesCouleur.map(hex => {
                const choisie = hex.toLowerCase() === couleurAffichee.toLowerCase()
                return (
                  <button
                    key={hex}
                    type="button"
                    aria-pressed={choisie}
                    aria-label={t('Couleur {hex}', { hex })}
                    onClick={() => h.choisirCouleur(hex)}
                    className="h-[38px] w-[38px] rounded-full transition-shadow motion-reduce:transition-none"
                    style={{ background: hex, boxShadow: choisie ? ANNEAU_CHOIX : 'inset 0 0 0 1px var(--v2-filet-fort)' }}
                  />
                )
              })}
            </div>
          </Verrou>
          <div className="mt-3 space-y-2" aria-live="polite">
            {contrasteInsuffisant(couleurAffichee) && (
              <Constat ton="ambre" role="status">{t('Sur cette couleur, le texte blanc des boutons se lit mal. Une teinte plus foncée sera plus lisible pour vos clients.')}</Constat>
            )}
            {h.couleurErreur && <Constat ton="rouge" role="alert">{h.couleurErreur}</Constat>}
            {(h.couleurEnAttente || (h.couleurFaite && !h.couleurErreur)) && (
              <p className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{h.couleurEnAttente ? t('Enregistrement…') : t('Enregistré.')}</p>
            )}
          </div>
        </CartePlus>

        {/* Fond et message n'existent que sur la page personnalisée : rien à montrer sinon
            (demande de Yanis, 2026-12-29). */}
        {personnalisee && <>
        <CartePlus empile id="fond" titre={t('Fond de la page')} sousTitre={t('Choisissez un fond ou importez votre photo.')}>
          <>
              <Verrou fonction="page_personnalisee">
                <div className="grid grid-cols-4 gap-x-3 gap-y-4">
                  <TuileFond nom={t('Original')} sous={t('Clair ou sombre')} choisi={original} onClick={() => h.choisirFond(null)}>
                    <span className="flex h-full w-full overflow-hidden rounded-[12px]" aria-hidden>
                      <span className="h-full w-1/2 bg-white" /><span className="h-full w-1/2 bg-[#16161a]" />
                    </span>
                  </TuileFond>
                  <TuileFond
                    nom={LIBELLE_FOND_PHOTO}
                    sous={photoActive ? t('Changer') : t('Importer')}
                    choisi={photoActive && fondCourant === h.fond}
                    onClick={onChoisirPhoto}
                    disabled={photoOccupee}
                    visuel={photoActive && h.fond ? { backgroundImage: `linear-gradient(${OVERLAY},${OVERLAY}), url(${h.fond})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
                  >
                    {!photoActive && <span className={`text-[22px] ${corps}`} aria-hidden>+</span>}
                  </TuileFond>
                  {BG_THEME_PRESETS.map(p => (
                    <TuileFond key={p.id} nom={p.name} sous={p.photo ? t('Photo') : t('Dégradé')} choisi={fondCourant === p.id} onClick={() => h.choisirFond(p.id)} visuel={visuelPreset(p)} />
                  ))}
                </div>
              </Verrou>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                <p className={`text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('{original} : vos clients choisissent eux-mêmes. Une photo est assombrie pour que le texte reste lisible.', { original: LIBELLE_FOND_ORIGINAL })}</p>
                {photoActive && (
                  <button type="button" onClick={onRetirerPhoto} disabled={photoOccupee} className={`text-[13px] ${corpsFort} text-[color:var(--v2-color-rouge)] disabled:opacity-60`}>{t('Retirer ma photo')}</button>
                )}
              </div>
              <div className="mt-2 space-y-2" aria-live="polite">
                <EtatEnvoi etat={h.fondPhoto} texteFait="Photo mise en ligne." />
                {h.fondErreur && <Constat ton="rouge" role="alert">{h.fondErreur}</Constat>}
              </div>
          </>
        </CartePlus>

        <CartePlus empile id="message" titre={t('Message d’accueil')} sousTitre={t('La phrase sous votre nom.')}>
            <form onSubmit={enregistrerMessage} noValidate>
              <label className="sr-only" htmlFor="apparence-message-bureau">{t('Votre message')}</label>
              <textarea
                id="apparence-message-bureau"
                value={message}
                onChange={e => { setMessage(e.target.value); setMessageRetour(null) }}
                rows={2}
                placeholder={MESSAGE_PAR_DEFAUT}
                className={`w-full resize-none rounded-[12px] border border-[color:var(--v2-filet-fort)] bg-[color:var(--v2-color-surface)] px-3.5 py-2.5 text-[14px] ${corps} outline-none focus:border-[color:var(--v2-color-accent)]`}
              />
              <div className="mt-2 flex items-center gap-3">
                <span className={`text-[12.5px] ${corps} ${messageTropLong(message) ? 'text-[color:var(--v2-color-ambre)]' : 'text-[color:var(--v2-color-gris)]'}`}>
                  {message.trim().length} / {MESSAGE_LONGUEUR_CONSEILLEE}
                </span>
                <span className="flex-1" aria-live="polite">
                  {messageRetour && <span className={`text-[13px] ${corps} ${messageRetour.ok ? 'text-[color:var(--v2-color-gris)]' : 'text-[color:var(--v2-color-rouge)]'}`}>{messageRetour.texte}</span>}
                </span>
                <button type="submit" disabled={!messageModifie || messageEnCours} className={`h-10 rounded-[11px] px-4 text-[13.5px] ${corpsFort} text-white disabled:opacity-50`} style={{ background: 'var(--v2-color-accent)' }}>
                  {messageEnCours ? t('Enregistrement…') : t('Enregistrer')}
                </button>
              </div>
            </form>
        </CartePlus>
        </>}
      </div>

      <div className="sticky top-4 min-w-0">
        <div className="rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-4">
          <p className={`mb-3 text-[14px] ${corpsFort}`}>
            {t('Aperçu en direct')} <span className={`${corps} text-[color:var(--v2-color-gris)]`}>· {t('ce que voient vos clients')}</span>
          </p>
          {apercu}
        </div>
      </div>

      {/* Sous les deux colonnes, sur toute la largeur : aucune ne finit dans le vide. */}
      <div className="col-span-full space-y-3">
        <CartePlus empile id="avis" titre={t('Avis et liens')} sousTitre={t('Pour rassurer vos clients.')}>
          <div className="grid grid-cols-3 gap-x-8 [&>*]:!border-t-0">
            <LigneCarte label={t('Ma note Google')} valeur={h.avisGoogle ? t('Renseigné') : t('Pas encore ajoutée')} droite={<BoutonLigne onClick={() => onOuvrir('avisGoogle')} label={h.avisGoogle ? t('Modifier') : t('Ajouter')} />} />
            <LigneCarte label={t('Mon site web')} valeur={h.site ? h.site.replace(/^https?:\/\//i, '') : t('Pas encore ajouté')} droite={<BoutonLigne onClick={() => onOuvrir('site')} label={h.site ? t('Modifier') : t('Ajouter')} />} />
            <LigneCarte label={t('Pixel de publicité')} valeur={h.pixel ? t('Meta · renseigné') : t('Meta (facultatif)')} droite={<BoutonLigne onClick={() => onOuvrir('pixel')} label={h.pixel ? t('Modifier') : t('Ajouter')} />} />
          </div>
        </CartePlus>

        <p className={`px-1 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>{personnalisee ? t('Logo, couleur et fond s’enregistrent tout seuls.') : t('Logo et couleur s’enregistrent tout seuls.')}</p>
      </div>
    </div>
  )
}

function BoutonLigne({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} className={`h-10 shrink-0 rounded-[11px] border border-[color:var(--v2-filet-fort)] px-4 text-[13.5px] ${corpsFort} hover:bg-[color:var(--v2-filet)]`}>
      {label}
    </button>
  )
}
