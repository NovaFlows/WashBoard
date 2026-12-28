'use client'

import { useState } from 'react'
import { ChevronRight, Plus } from 'lucide-react'
import { PRESSION, corps, corpsFort, titre } from '@/components/dashboard/FeuilleV2'
import OngletsDocuments from '@/components/dashboard/OngletsDocuments'
import { Constat } from '@/components/dashboard/PrestationsUiV2'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import { useLocale, useT } from '@/components/i18n/I18nProvider'
import { GENRES, LIBELLE_RYTHME, TITRE_MODELE, contratFini, euros, manqueAuModele, type ContratListe, type GenreContrat } from '@/lib/contrats'
import { appelContrats, type EcranContrats } from '@/lib/contratsApi'
import { EnTete, GRIS, NOIR, Section } from './communs'
import EditeurModeleV2 from './EditeurModeleV2'
import FeuilleContratEntrepriseV2, { type PrestationContrat } from './FeuilleContratEntrepriseV2'
import FeuilleContratV2 from './FeuilleContratV2'

// « Contrats » (Alexandre, 2026-12-25) : le laveur compose ses deux modèles, envoie un contrat à une entreprise, et suit ceux qui
// courent. L'abonnement du particulier se propose tout seul après sa réservation.

type Etat = { texte: string; ton: 'vert' | 'ambre' | 'gris' }

function Rang({ haut, bas, etat, onClick }: { haut: string; bas: string; etat?: Etat; onClick: () => void }) {
  return <li><button type="button" onClick={onClick} className="flex min-h-[62px] w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors active:bg-[color:var(--v2-filet)]">
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className={`truncate text-[15px] ${corpsFort}`}>{haut}</span>
      <span className={`truncate text-[12.5px] ${corps} ${GRIS}`}>{bas}</span>
    </span>
    {etat && <span className={`flex shrink-0 items-center gap-1.5 text-[12.5px] ${corps} ${GRIS}`}>
      <span className="h-[7px] w-[7px] rounded-full" style={{ background: `var(--v2-color-${etat.ton})` }} aria-hidden />{etat.texte}
    </span>}
    <ChevronRight size={18} aria-hidden className={`shrink-0 ${GRIS}`} />
  </button></li>
}

export default function ContratsV2({ initial, prestations, fuseau, aujourdhui, ouvertInitial = null }: {
  initial: EcranContrats; prestations: PrestationContrat[]; fuseau: string; aujourdhui: string
  /** Contrat ouvert depuis un rendez-vous. */
  ouvertInitial?: string | null
}) {
  const t = useT()
  const loc = useLocale()
  const grandEcran = useGrandEcran()
  const [ecran, setEcran] = useState(initial)
  const [modele, setModele] = useState<GenreContrat | null>(null)
  const [nouveau, setNouveau] = useState(false)
  const [ouvert, setOuvert] = useState(ouvertInitial)
  const [erreur, setErreur] = useState<string | null>(null)

  const relire = () => appelContrats<EcranContrats>('').then(e => { setEcran(e); setErreur(null) }).catch(e => setErreur((e as Error).message))
  const jour = (iso: string) => new Date(iso).toLocaleDateString(loc, { timeZone: fuseau, day: 'numeric', month: 'long' })
  const fini = (c: ContratListe) => c.statut === 'arrete' || contratFini(c, aujourdhui)

  if (modele) return <EditeurModeleV2 genre={modele} etat={ecran.modeles[modele]} vendeur={ecran.vendeur} onRetour={() => setModele(null)}
    onEnregistre={etat => setEcran(e => ({ ...e, modeles: { ...e.modeles, [modele]: etat } }))} />

  const { contrats, modeles } = ecran
  const aPlacer = contrats.filter(c => c.statut === 'actif' && c.a_placer.length > 0)
  const aSigner = contrats.filter(c => c.statut === 'envoye')
  const enCours = contrats.filter(c => c.statut === 'actif' && !fini(c))
  const termines = contrats.filter(c => c.statut === 'refuse' || fini(c))
  const choisi = contrats.find(c => c.id === ouvert)
  const nom = (c: ContratListe) => c.entreprise || c.nom
  const rang = (c: ContratListe, etat: Etat, bas = `${c.prestation} · ${t(LIBELLE_RYTHME[c.rythme])} · ${euros(c.prix)}`) =>
    <Rang key={c.id} haut={nom(c)} bas={bas} etat={etat} onClick={() => setOuvert(c.id)} />

  const ajouter = <button type="button" onClick={() => setNouveau(true)} className={`${NOIR} px-3.5`} style={PRESSION}><Plus size={17} aria-hidden />{t('Contrat')}</button>

  return <div className={`${grandEcran ? '' : 'max-w-3xl mx-auto -mx-3 sm:-mx-4 -mt-6 px-3 sm:px-4 pt-3'} pb-6 bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]`}>
    {/* Ordinateur : même en-tête que Devis et Factures, pour que rien ne saute en changeant d'onglet. */}
    {grandEcran
      ? <div className="mb-5 flex items-center gap-1 pb-2"><h1 className={`min-w-0 flex-1 text-[21px] ${titre}`}>{t('Documents')}</h1>{ajouter}</div>
      : <EnTete titre={t('Documents')} retour="/dashboard/parametres" droite={ajouter} />}
    <OngletsDocuments actif="contrats" />
    {erreur && <Constat ton="rouge" role="alert">{t(erreur)}</Constat>}

    {aPlacer.length > 0 && <Section titre={t('Dates à placer')}>
      {aPlacer.map(c => rang(c, { ton: 'ambre', texte: t('Créneau pris') }, c.a_placer.map(d => jour(`${d}T12:00:00Z`)).join(', ')))}
    </Section>}

    <Section titre={t('Mes modèles')}>{GENRES.map(g => {
      const m = modeles[g]
      return <Rang key={g} haut={t(TITRE_MODELE[g])} onClick={() => setModele(g)}
        bas={g === 'entreprise' ? t('Vous l’envoyez vous-même') : m.propose ? t('Proposé après chaque réservation') : t('Pas encore proposé aux clients')}
        etat={manqueAuModele(g, m.modele) ? { ton: 'ambre', texte: m.modele.signature ? t('À compléter') : t('À signer par vous') } : undefined} />
    })}</Section>

    {aSigner.length > 0 && <Section titre={t('En attente de signature')}>{aSigner.map(c => rang(c, { ton: 'ambre', texte: jour(c.created_at) }))}</Section>}
    {enCours.length > 0 && <Section titre={t('En cours')}>{enCours.map(c => rang(c, { ton: 'vert', texte: c.prochain ? jour(c.prochain) : t('Signé') }))}</Section>}
    {termines.length > 0 && <Section titre={t('Terminés')}>
      {termines.map(c => rang(c, { ton: 'gris', texte: c.statut === 'refuse' ? t('Refusé') : c.statut === 'arrete' ? t('Arrêté') : t('Terminé') }))}
    </Section>}

    {contrats.length === 0 && <p className={`mt-5 px-0.5 text-[13.5px] leading-relaxed ${corps} ${GRIS}`}>
      {t('Signez votre modèle, puis allumez-le : chaque client pourra s’abonner juste après avoir réservé. Ses lavages se placent ensuite tout seuls dans votre agenda.')}
    </p>}

    {nouveau && <FeuilleContratEntrepriseV2 modele={modeles.entreprise.modele} vendeur={ecran.vendeur} prestations={prestations} fuseau={fuseau}
      onClose={() => setNouveau(false)} onModele={() => { setNouveau(false); setModele('entreprise') }} onCree={() => void relire()} />}
    {choisi && <FeuilleContratV2 key={choisi.id} contrat={choisi} fini={fini(choisi)} fuseau={fuseau} nomLaveur={ecran.vendeur.nom}
      onClose={() => setOuvert(null)} onChange={relire} />}
  </div>
}
