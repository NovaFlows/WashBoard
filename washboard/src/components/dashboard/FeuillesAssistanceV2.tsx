'use client'

import { useEffect, useRef, useState } from 'react'
import { Phone, Send } from 'lucide-react'
import { Feuille, BOUTON, CHAMP, PRESSION, corps } from '@/components/dashboard/FeuilleV2'
import { Constat } from '@/components/dashboard/PrestationsUiV2'
import { BoutonJoindrePhotoV2, NotePhotosV2, usePhotosJointes, VignettesAvantEnvoiV2 } from '@/components/dashboard/JoindrePhotosV2'
import { PhotosMessageV2 } from '@/components/dashboard/PhotosMessageV2'
import { TEXTE_PHOTOS_SEULES } from '@/lib/photosSupport'
import { estClavierTactile, shouldSendOnEnter } from '@/lib/composerKeyboard'
import { formatSupportDate, type SupportThread } from '@/lib/support'
import { useT } from '@/components/i18n/I18nProvider'
import { lienWhatsapp, lirePropositionAppel, numeroLisible } from '@/lib/appelWhatsapp'

// Feuilles du bas de « Aide et assistance » : poser une nouvelle question, et lire /
// poursuivre une conversation avec l'équipe. La logique d'envoi vient de `useSupportThreads`.

type Erreur = { message: string; texte: string; photos?: File[] }

const CHAMP_TEXTE = `${CHAMP} h-auto min-h-[7.5rem] resize-none py-3 leading-snug`

/** Nouvelle question : un champ, « Envoyer ». Un envoi qui échoue ramène ici avec le texte et les
 *  photos (jamais perdus) et la phrase d'échec. */
export function FeuilleNouvelleQuestionV2({
  erreur, onEnvoyer, onClose,
}: { erreur: Erreur | null; onEnvoyer: (texte: string, photos: File[]) => void; onClose: () => void }) {
  const tr = useT()
  const [texte, setTexte] = useState(erreur?.texte ?? '')
  const photos = usePhotosJointes()
  const { restituer } = photos
  const peutEnvoyer = (texte.trim() !== '' || photos.prets.length > 0) && !photos.enPreparation

  const photosRestituees = erreur?.photos
  useEffect(() => { if (photosRestituees?.length) restituer(photosRestituees) }, [photosRestituees, restituer])

  function valider(e: React.FormEvent) {
    e.preventDefault()
    if (!peutEnvoyer) return
    onEnvoyer(texte.trim(), photos.prets)
    photos.vider()
  }

  return (
    <Feuille
      titre={tr('Nouvelle question')}
      sousTitre={tr('Une personne de l’équipe vous répond en moins de 24 h.')}
      onClose={onClose}
      pied={
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className={`${BOUTON} flex-1 border border-[color:var(--v2-filet-fort)] text-[color:var(--v2-color-gris)]`}
            style={PRESSION}
          >
            {tr('Annuler')}
          </button>
          <button
            type="submit"
            form="assistance-nouvelle"
            disabled={!peutEnvoyer}
            className={`${BOUTON} flex-[1.4] text-white`}
            style={{ background: 'var(--v2-color-accent)', ...PRESSION }}
          >
            {tr('Envoyer')}
          </button>
        </div>
      }
    >
      <form
        id="assistance-nouvelle"
        onSubmit={valider}
        noValidate
        {...photos.zoneDepot}
        className={`rounded-[var(--v2-radius-bouton)] ${photos.survol ? 'ring-2 ring-[color:var(--v2-color-accent)]/50 ring-offset-4 ring-offset-[color:var(--v2-color-surface)]' : ''}`}
      >
        <label htmlFor="assistance-texte" className="sr-only">{tr('Décrivez ce qui vous bloque')}</label>
        <textarea
          id="assistance-texte"
          value={texte}
          onChange={e => setTexte(e.target.value)}
          onPaste={photos.surColle}
          placeholder={tr('Décrivez ce qui vous bloque…')}
          rows={5}
          autoFocus
          className={CHAMP_TEXTE}
        />
        <VignettesAvantEnvoiV2 photos={photos} />
        <div className="mt-3"><BoutonJoindrePhotoV2 photos={photos} avecLibelle /></div>
        <NotePhotosV2 photos={photos} />
        {erreur && <div className="mt-3"><Constat ton="rouge" role="alert">{erreur.message}</Constat></div>}
      </form>
    </Feuille>
  )
}

/** Les bulles d'une conversation, du plus ancien message au plus récent — extrait de
 *  `FeuilleFilV2` (passe « Plus bureau, second lot », 2026-10-06) pour être réutilisé TEL QUEL
 *  dans le panneau de conversation du grand écran (`AssistanceV2.tsx`), qui n'a pas de
 *  `Feuille` autour de lui (liste à gauche, conversation à droite en permanence — pas de
 *  feuille qui monte par-dessus quand il y a la place). Aucune logique n'a bougé : seul
 *  l'emballage (`Feuille` ou pas) change selon l'appelant. */
export function BullesConversationV2({ fil, erreur, finRef }: {
  fil: SupportThread
  erreur: Erreur | null
  /** Ancre de défilement automatique vers le dernier message — posée par l'appelant, qui
   *  sait si son conteneur défile lui-même (la feuille) ou délègue à un parent (le panneau). */
  finRef: React.RefObject<HTMLDivElement | null>
}) {
  const tr = useT()
  return (
    <div className="space-y-2.5 pb-1">
      {fil.messages.map((m, i) => {
        const moi = m.from === 'laveur'
        const dernier = i === fil.messages.length - 1
        // Proposition d'appel de l'équipe : carte avec bouton WhatsApp (voir lib/appelWhatsapp.ts).
        const appel = moi ? null : lirePropositionAppel(m.text)
        return (
          <div key={m.id} className={`flex flex-col ${moi ? 'items-end' : 'items-start'}`}>
            <div
              className={`max-w-[86%] rounded-[18px] px-3.5 py-2.5 ${
                moi
                  ? 'rounded-br-[6px] text-white'
                  : 'rounded-bl-[6px] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)]'
              }`}
              style={moi ? { background: 'var(--v2-color-accent)' } : undefined}
            >
              <span className="sr-only">{moi ? tr('Vous') : tr('Support WashBoard')} : </span>
              {m.photos && m.photos.length > 0 && <PhotosMessageV2 photos={m.photos} />}
              {appel ? (
                <div className="space-y-2.5">
                  <p className={`text-[15px] leading-snug ${corps}`}>{tr('On en parle de vive voix ? Appelle {prenom} sur WhatsApp.', { prenom: appel.prenom })}</p>
                  <a
                    href={lienWhatsapp(appel.numero)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-12 items-center justify-center gap-2 rounded-[var(--v2-radius-bouton)] px-4 text-[15px] font-semibold text-white"
                    style={{ background: 'var(--v2-color-vert)', ...PRESSION }}
                  >
                    <Phone size={17} aria-hidden /> {tr('Appeler {prenom} sur WhatsApp', { prenom: appel.prenom })}
                  </a>
                  <p className={`text-[12px] ${corps} text-[color:var(--v2-color-gris)]`}>{numeroLisible(appel.numero)}</p>
                </div>
              ) : !(m.photos?.length && m.text === TEXTE_PHOTOS_SEULES) && (
                <p className={`whitespace-pre-wrap text-[15px] leading-snug ${corps}`}>{m.text}</p>
              )}
              <p className={`mt-1 text-[11px] ${corps} ${moi ? 'text-white/70' : 'text-[color:var(--v2-color-gris)]'}`}>
                {formatSupportDate(m.createdAt)}
              </p>
            </div>
            {dernier && moi && fil.vuParEquipe && (
              <p className={`mr-1 mt-1 text-[11px] ${corps} text-[color:var(--v2-color-gris)]`}>{tr('Vu')}</p>
            )}
          </div>
        )
      })}
      {erreur && <div className="pt-1"><Constat ton="rouge" role="alert">{erreur.message}</Constat></div>}
      <div ref={finRef} aria-hidden />
    </div>
  )
}

/** Le champ de réponse fixé en bas d'une conversation — même extraction que ci-dessus, pour la
 *  même raison : partagé entre la feuille (mobile) et le panneau inline (grand écran). */
export function ComposerReponseV2({ texte, onChange, onEnvoyer, photosRestituees, onHauteur }: {
  texte: string
  onChange: (texte: string) => void
  onEnvoyer: (photos: File[]) => void
  /** Photos d'un envoi en échec : elles reviennent dans le champ avec le texte. */
  photosRestituees?: File[]
  /** Appelé quand les vignettes changent la hauteur du champ (le parent recale le défilement). */
  onHauteur?: () => void
}) {
  const tr = useT()
  const champ = useRef<HTMLTextAreaElement>(null)
  const photos = usePhotosJointes()
  const { restituer } = photos
  const nbItems = photos.items.length
  const peutEnvoyer = (texte.trim() !== '' || photos.prets.length > 0) && !photos.enPreparation
  // Grandit avec le texte (une ligne au départ, à la hauteur des boutons, environ huit au plus, puis défile) : on relit ce qu'on écrit.
  useEffect(() => {
    const c = champ.current
    if (!c) return
    c.style.height = 'auto'
    c.style.height = `${Math.min(c.scrollHeight + 2, 200)}px`
  }, [texte])
  useEffect(() => { if (photosRestituees?.length) restituer(photosRestituees) }, [photosRestituees, restituer])
  const hauteur = useRef(onHauteur)
  useEffect(() => { hauteur.current = onHauteur })
  useEffect(() => { hauteur.current?.() }, [nbItems])

  function soumettre() {
    if (!peutEnvoyer) return
    onEnvoyer(photos.prets)
    photos.vider()
  }
  function auTouche(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (!shouldSendOnEnter(e, estClavierTactile())) return
    e.preventDefault()
    soumettre()
  }
  return (
    <form
      onSubmit={e => { e.preventDefault(); soumettre() }}
      {...photos.zoneDepot}
      className={`rounded-[var(--v2-radius-bouton)] ${photos.survol ? 'ring-2 ring-[color:var(--v2-color-accent)]/50 ring-offset-4 ring-offset-[color:var(--v2-color-surface)]' : ''}`}
    >
      <VignettesAvantEnvoiV2 photos={photos} />
      <div className={`flex items-end gap-2 ${nbItems > 0 ? 'pt-3' : 'pt-1'}`}>
        <BoutonJoindrePhotoV2 photos={photos} />
        <label htmlFor="assistance-reponse" className="sr-only">{tr('Votre message')}</label>
        <textarea
          ref={champ}
          id="assistance-reponse"
          value={texte}
          onChange={e => onChange(e.target.value)}
          onKeyDown={auTouche}
          onPaste={photos.surColle}
          placeholder={tr('Votre message…')}
          rows={1}
          className={`${CHAMP} h-auto min-h-12 resize-none py-3 leading-[22px]`}
        />
        <button
          type="submit"
          disabled={!peutEnvoyer}
          aria-label={tr('Envoyer')}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--v2-radius-bouton)] text-white transition-transform active:scale-[.94] disabled:opacity-40 motion-reduce:transition-none"
          style={{ background: 'var(--v2-color-accent)', ...PRESSION }}
        >
          <Send size={20} strokeWidth={2} aria-hidden />
        </button>
      </div>
      <NotePhotosV2 photos={photos} />
    </form>
  )
}

/** Une conversation en feuille (mobile / PWA téléphone) : les messages, puis le champ de
 *  réponse fixé en bas — `BullesConversationV2` et `ComposerReponseV2` dans l'emballage
 *  `Feuille`. Sur grand écran, `AssistanceV2.tsx` compose les deux mêmes pièces SANS cette
 *  feuille (la conversation a sa propre colonne, toujours visible). */
export function FeuilleFilV2({
  fil, erreur, onEnvoyer, onClose,
}: { fil: SupportThread; erreur: Erreur | null; onEnvoyer: (texte: string, photos: File[]) => void; onClose: () => void }) {
  const [texte, setTexte] = useState('')
  const fin = useRef<HTMLDivElement>(null)

  // Un envoi qui échoue ne fait pas perdre ce qui a été écrit.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- texte restitué après un envoi en échec
  useEffect(() => { if (erreur) setTexte(erreur.texte) }, [erreur])

  // Toujours sur le dernier message : à l'ouverture et à chaque nouveau.
  useEffect(() => { fin.current?.scrollIntoView({ block: 'end' }) }, [fil.messages.length])

  function envoyer(photos: File[]) {
    const t = texte.trim()
    if (!t && photos.length === 0) return
    onEnvoyer(t, photos)
    setTexte('')
  }

  return (
    <Feuille
      titre={fil.title}
      sousTitre={fil.status === 'resolue' ? 'Résolue' : 'Ouverte'}
      onClose={onClose}
      pied={<ComposerReponseV2
          texte={texte}
          onChange={setTexte}
          onEnvoyer={envoyer}
          photosRestituees={erreur?.photos}
          onHauteur={() => fin.current?.scrollIntoView({ block: 'end' })}
        />}
    >
      <BullesConversationV2 fil={fil} erreur={erreur} finRef={fin} />
    </Feuille>
  )
}

