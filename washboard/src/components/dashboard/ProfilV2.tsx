'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CarteListe } from '@/components/dashboard/ListeV2'
import { LigneDeuxNiveaux as Ligne } from '@/components/dashboard/PrestationsUiV2'
import { Section } from '@/components/dashboard/PrestationsV2'
import { corps, titre } from '@/components/dashboard/FeuilleV2'
import { FeuilleAdresseDepartV2, FeuilleEquipeV2, FeuilleTexteV2 } from '@/components/dashboard/FeuillesProfilV2'
import {
  CarteEtatCompte, FeuilleDeplacementV2, FeuillePauseV2, FeuilleSuppressionV2,
} from '@/components/dashboard/FeuillesReglagesV2'
import { useOffre } from '@/components/dashboard/OffreContext'
import { requiredPlanLabel } from '@/lib/plan'
import FeuilleCentreAutoV2 from '@/components/dashboard/FeuilleCentreAutoV2'
import { ReglagesCentreAutoSchema, resumeCentreAuto, type ReglagesCentreAuto } from '@/lib/centreAutoSchema'
import FeuilleFacturationV2 from '@/components/dashboard/FeuilleFacturationV2'
import { FeuilleEmailV2, FeuilleMotDePasseV2, FeuilleTelephoneV2 } from '@/components/dashboard/FeuillesConnexionV2'
import { actionCompte, enregistrerCentreAuto, enregistrerProfil, type ChampsProfil } from '@/lib/profilApi'
import {
  resumeAdresseDepart, resumeEmail, resumeEquipe, resumeFacturation, resumeFraisDeplacement, resumeNomEntreprise,
  resumeTelephone,
  validerNomEntreprise,
} from '@/lib/profil'
import { infosFacturationManquantes } from '@/lib/facture'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import ListeReglagesV2 from '@/components/dashboard/ListeReglagesV2'
import type { WasherNavigateur } from '@/lib/washerNavigateur'
import RetourV2 from '@/components/dashboard/RetourV2'
import { useT } from '@/components/i18n/I18nProvider'

// « Mon profil » — refonte 2026, destination NEUVE de « Plus » (Alexandre, 2026-09-26 : la
// ligne « Équipe » devient « Mon profil », et c'est là-dedans qu'on renseigne son téléphone,
// son adresse de départ, le nom de l'entreprise, son statut pour les factures, son adresse
// mail et son mot de passe).
//
// Trois sections : l'entreprise (ce que voient les clients et ce qui calcule les trajets), la
// facturation (les mentions légales portées sur les factures), et la connexion (identifiants).
// Chaque ligne ouvre sa feuille ; aucune saisie n'est enregistrée sans un « Enregistrer ».
//
// Le nombre de laveurs vient de l'ancienne ligne « Équipe » : il n'a pas d'autre écran v2, et
// le perdre reviendrait à ne plus pouvoir régler les rendez-vous simultanés depuis la PWA.
//
// Depuis le 2026-09-30, cet écran porte AUSSI ce qui n'existait que sur l'ancien « Tous les
// réglages » : les frais de déplacement (à côté de l'adresse de départ dont ils dépendent) et,
// en bas, la mise en pause / suppression du compte. Cet ancien écran n'est plus atteignable
// depuis la PWA : `/parametres/tout` y renvoie ici (voir `ToutLesReglages.tsx`).

type Feuille =
  | 'nom' | 'telephone' | 'adresse' | 'deplacement' | 'centre' | 'equipe' | 'facturation' | 'email' | 'motDePasse'
  | 'pause' | 'suppression' | null

export default function ProfilV2({ washer, email, peutEquipe, peutComptes = false, laveursActifs = 0, centreAuto = null }: { washer: WasherNavigateur; email: string; peutEquipe: boolean; peutComptes?: boolean; laveursActifs?: number; centreAuto?: unknown }) {
  const t = useT()
  const router = useRouter()
  const grandEcran = useGrandEcran()
  const { peut } = useOffre()
  const [maintenant] = useState(() => Date.now())
  // Copie locale : la ligne change tout de suite après un enregistrement réussi, sans attendre
  // le rechargement de la page (`router.refresh()`, lancé en plus pour le reste de l'écran).
  const [fiche, setFiche] = useState(washer)
  // Arrivée par un lien du guide (`#facturation`, « que dois-je remplir pour facturer ? ») :
  // la feuille visée s'ouvre d'office. Lu au montage, l'ancre n'existant pas au rendu serveur.
  const [feuille, setFeuille] = useState<Feuille>(null)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ancre lue au montage
    if (window.location.hash === '#facturation') setFeuille('facturation')
  }, [])

  const fermer = () => setFeuille(null)
  const [centre, setCentre] = useState<ReglagesCentreAuto | null>(() => {
    const r = ReglagesCentreAutoSchema.safeParse(centreAuto)
    return r.success ? r.data : null
  })

  async function enregistrerCentre(r: ReglagesCentreAuto): Promise<string | null> {
    const res = await enregistrerCentreAuto(r)
    if (!res.ok) return res.message
    setCentre(r)
    router.refresh()
    return null
  }

  /** Enregistre, met la fiche à jour, et rend `null` — ou la phrase d'échec, affichée dans la
   *  feuille, qui reste alors ouverte avec la saisie. */
  async function enregistrer(champs: ChampsProfil): Promise<string | null> {
    const r = await enregistrerProfil(champs)
    if (!r.ok) return r.message
    setFiche(f => ({ ...f, ...champs }) as WasherNavigateur)
    router.refresh()
    return null
  }

  const nom = resumeNomEntreprise(fiche.name, t)
  const telephone = resumeTelephone(fiche.phone, t)
  const adresse = resumeAdresseDepart(fiche.base_address, t)
  const paliers = fiche.travel_fee_tiers ?? []
  const deplacement = paliers.length === 0 && !peut('frais_deplacement')
    ? { texte: t('Inclus dans l’offre {requiredPlanLabel}', { requiredPlanLabel: requiredPlanLabel('frais_deplacement') }) }
    : resumeFraisDeplacement(paliers, t)
  const etatCompte = fiche.account_status === 'deactivated' || fiche.account_status === 'pending_deletion'
    ? fiche.account_status : null
  // Le réglage manuel ne descend jamais sous le nombre de laveurs actifs (capacité réelle des créneaux).
  const equipe = resumeEquipe(Math.max(fiche.team_size ?? 1, laveursActifs), peutEquipe, t)
  const facturation = resumeFacturation(fiche, t)
  const courriel = resumeEmail(email, t)

  async function reactiver(): Promise<string | null> {
    const r = await actionCompte('reactivate')
    if (!r.ok) return r.message
    setFiche(f => ({ ...f, account_status: 'active', deletion_scheduled_at: null }) as WasherNavigateur)
    router.refresh()
    return null
  }

  function compteChange(etat: 'deactivated' | 'pending_deletion') {
    setFiche(f => ({
      ...f,
      account_status: etat,
      deletion_scheduled_at: etat === 'pending_deletion' ? new Date().toISOString() : null,
    }) as WasherNavigateur)
    router.refresh()
  }

  const contenu = (
    <div className={grandEcran
      ? 'text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]'
      : 'max-w-3xl mx-auto -mx-3 sm:-mx-4 -mt-6 px-3 sm:px-4 pt-3 pb-6 bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]'}
    >
      <div className="flex items-center gap-1 pb-2">
        <RetourV2 href="/dashboard/parametres" hrefBureau="/dashboard/parametres/compte#entreprise" label={t('Mon compte')} ariaLabel={t('Retour à Plus')} />
        <div className="min-w-0 flex-1">
          <h1 className={`text-[24px] leading-none ${titre}`}>{t('Mon profil')}</h1>
          <p className={`mt-1.5 text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>
            {t('Votre entreprise, vos factures, votre connexion')}
          </p>
        </div>
      </div>

      {etatCompte && (
        <CarteEtatCompte
          etat={etatCompte}
          programmeeLe={fiche.deletion_scheduled_at ?? null}
          maintenant={maintenant}
          onReactiver={reactiver}
        />
      )}

      <div className={grandEcran ? 'mt-2 grid grid-cols-2 items-start gap-5' : undefined}>
      <div className={grandEcran ? 'min-w-0 [&>section:first-child]:!mt-0' : undefined}>
      <Section titre={t('Mon entreprise')}>
        <CarteListe>
          <ul className="divide-y divide-[color:var(--v2-filet)]">
            <Ligne label={t('Nom de l’entreprise')} valeur={nom.texte} ton={nom.ton} tronquer onClick={() => setFeuille('nom')} />
            <Ligne label={t('Adresse de départ')} valeur={adresse.texte} ton={adresse.ton} onClick={() => setFeuille('adresse')} />
            <Ligne label={t('Frais de déplacement')} valeur={deplacement.texte} onClick={() => setFeuille('deplacement')} />
            <Ligne label={t('Centre auto')} valeur={resumeCentreAuto(centre, t)} onClick={() => setFeuille('centre')} />
            <Ligne
              label={t('Nombre de laveurs')}
              valeur={equipe.texte}
              onClick={() => (peutEquipe ? setFeuille('equipe') : router.push('/dashboard/abonnement'))}
            />
            {peutComptes && (
              <Ligne label={t('Mes laveurs')} valeur={t('Comptes et mots de passe')} actionBureau={t('Ouvrir')} onClick={() => router.push('/dashboard/parametres/equipe')} />
            )}
          </ul>
        </CarteListe>
      </Section>

      <Section titre={t('Facturation')}>
        <CarteListe>
          <ul>
            <Ligne
              label={t('Mes informations de facturation')}
              valeur={facturation.texte}
              ton={facturation.ton}
              onClick={() => setFeuille('facturation')}
            />
          </ul>
        </CarteListe>
        <p className={`mt-2 px-0.5 text-[12.5px] leading-snug ${corps} text-[color:var(--v2-color-gris)]`}>
          {t('Tant qu’il manque une information, vos clients reçoivent un récapitulatif à la place d’une facture.')}
        </p>
      </Section>

      </div>

      <div className={grandEcran ? 'min-w-0 [&>section:first-child]:!mt-0' : undefined}>
      <Section titre={t('Ma connexion')}>
        <CarteListe>
          <ul className="divide-y divide-[color:var(--v2-filet)]">
            <Ligne label={t('Adresse e-mail')} valeur={courriel.texte} ton={courriel.ton} tronquer onClick={() => setFeuille('email')} />
            <Ligne label={t('Téléphone')} valeur={telephone.texte} ton={telephone.ton} onClick={() => setFeuille('telephone')} />
            <Ligne label={t('Mot de passe')} valeur="••••••••" onClick={() => setFeuille('motDePasse')} />
          </ul>
        </CarteListe>
      </Section>

      {!etatCompte && (
        <Section titre={t('Mon compte')}>
          <CarteListe>
            <ul className="divide-y divide-[color:var(--v2-filet)]">
              <Ligne
                label={t('Mettre mon compte en pause')}
                valeur={t('Masque votre page de réservation. Réversible.')}
                actionBureau={t('Mettre en pause')}
                onClick={() => setFeuille('pause')}
              />
              <Ligne
                label={t('Supprimer mon compte')}
                valeur={t('Efface vos données après 30 jours.')}
                actionBureau={t('Supprimer')}
                onClick={() => setFeuille('suppression')}
              />
            </ul>
          </CarteListe>
        </Section>
      )}

      </div>
      </div>

      {feuille === 'nom' && (
        <FeuilleTexteV2
          titre={t('Nom de l’entreprise')}
          sousTitre={t('Ce que vos clients voient sur votre page de réservation.')}
          etiquette={t('Nom')}
          valeur={fiche.name ?? ''}
          placeholder={t('AutoNettoyage')}
          valider={s => validerNomEntreprise(s, t)}
          onEnregistrer={v => enregistrer({ name: v })}
          onClose={fermer}
        />
      )}
      {feuille === 'telephone' && (
        <FeuilleTelephoneV2
          telephone={fiche.phone ?? null}
          onChange={tel => { setFiche(f => ({ ...f, phone: tel }) as WasherNavigateur); router.refresh() }}
          onClose={fermer}
        />
      )}
      {feuille === 'adresse' && (
        <FeuilleAdresseDepartV2
          adresse={fiche.base_address ?? ''}
          onEnregistrer={v => enregistrer({ base_address: v })}
          onClose={fermer}
        />
      )}
      {feuille === 'deplacement' && (
        <FeuilleDeplacementV2
          paliers={paliers}
          mode={fiche.travel_fee_mode ?? 'base'}
          onEnregistrer={champs => enregistrer(champs)}
          onClose={fermer}
        />
      )}
      {feuille === 'centre' && (
        <FeuilleCentreAutoV2
          reglages={centre}
          adresseDeBase={fiche.base_address ?? null}
          onEnregistrer={enregistrerCentre}
          onClose={fermer}
        />
      )}
      {feuille === 'pause' && <FeuillePauseV2 onFait={() => compteChange('deactivated')} onClose={fermer} />}
      {feuille === 'suppression' && (
        <FeuilleSuppressionV2 nom={fiche.name ?? ''} onFait={() => compteChange('pending_deletion')} onClose={fermer} />
      )}
      {feuille === 'equipe' && (
        <FeuilleEquipeV2
          nombre={Math.max(fiche.team_size ?? 1, laveursActifs)}
          laveursActifs={laveursActifs}
          onEnregistrer={n => enregistrer({ team_size: n })}
          onClose={fermer}
        />
      )}
      {feuille === 'facturation' && (
        <FeuilleFacturationV2 washer={fiche} onEnregistrer={enregistrer} onClose={fermer} />
      )}
      {feuille === 'email' && <FeuilleEmailV2 email={email} onClose={fermer} />}
      {feuille === 'motDePasse' && <FeuilleMotDePasseV2 email={email} onClose={fermer} />}
    </div>
  )

  if (!grandEcran) return contenu

  // Pas de prop `liste` ici, contrairement aux 4 autres écrans : `ProfilV2` reçoit déjà la
  // fiche laveur ENTIÈRE (`washer`), colonnes de facturation comprises — la dériver depuis
  // `fiche` directement évite de faire remonter encore une fois les mêmes champs par un bundle
  // séparé (voir le rapport de la passe).
  return (
    <div className="flex flex-col gap-5">
      <div className="w-full">
        <ListeReglagesV2
          nom={fiche.name}
          slug={fiche.slug}
          brandColor={fiche.brand_color}
          plan={fiche.plan}
          grandfathered={fiche.grandfathered}
          facturationIncomplete={infosFacturationManquantes(fiche).length > 0}
          selection="profil"
        />
      </div>
      <div className="min-w-0 flex-1">{contenu}</div>
    </div>
  )
}
