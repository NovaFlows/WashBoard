'use client'

import { CarteListe, Ligne, NonLus } from '@/components/dashboard/ListeV2'
import { corps } from '@/components/dashboard/FeuilleV2'
import { useSupportBadges } from '@/components/dashboard/SupportBadgesContext'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import type { LaveurResume } from '@/lib/resumeLaveurs'
import { echeanceEnClair } from '@/lib/paiementsLaveurs'
import EcranEquipe, { Section } from './EcranEquipe'
import TableauEquipe from './TableauEquipe'
import type { ProspectARappeler } from '@/lib/prospects'
import type { ResumeMembre } from '@/lib/espaceEquipe'
import CartesEquipe from './CartesEquipe'
import TachesEquipe from './TachesEquipe'
import type { SuiviUsage } from '@/lib/ia/suiviUsage'
import UtilisationEquipeIA from './UtilisationEquipeIA'
import ActiviteLaveursJour from './ActiviteLaveursJour'
import type { Idee, Tache } from '@/lib/tachesEquipe'

// Accueil de l'espace équipe : trois portes, chacune avec ce qui l'attend.
// Avant (2026-11-05), tout s'empilait sur une seule page à l'ancien design :
// formulaire d'accès, expéditeurs, boîte de questions. Sur ordinateur, un tableau
// de bord à la place (TableauEquipe).

type Resume = { nouveaux: number | null; total: number | null; expediteursEnAttente: number | null; aRelancer: number | null }
/** Null tant que la table `prospects` n'existe pas. */
export type ResumeProspects = { total: number; aTrier: number; aRappeler: number } | null

const nombre = (n: number | null, un: string, plusieurs: string) => n == null ? undefined : n === 0 ? undefined : `${n} ${n > 1 ? plusieurs : un}`

export default function AccueilEquipeV2({ resume, email, laveurs, maintenant, prospects = null, rappelsProspects = [], equipe = [], taches = [], tachesActives = false, enCoursActif = false, idees = [], ideesActives = false, usageIA = null }: { usageIA?: SuiviUsage | null; idees?: Idee[]; ideesActives?: boolean; taches?: Tache[]; tachesActives?: boolean; enCoursActif?: boolean; resume: Resume; email: string | null; laveurs: LaveurResume[]; maintenant: number; prospects?: ResumeProspects; rappelsProspects?: ProspectARappeler[]; equipe?: ResumeMembre[] }) {
  const { unreadTeamCount } = useSupportBadges()
  const grandEcran = useGrandEcran()
  const suivants = laveurs.filter(l => l.echeance).sort((a, b) => a.echeance!.localeCompare(b.echeance!))
  const now = new Date(maintenant)
  const prochainPaiement = suivants.length ? `${suivants[0].name} · ${echeanceEnClair(suivants[0].echeance!, now)}` : undefined
  const potentiels = laveurs.filter(l => l.potentiel === 'fort' || l.potentiel === 'moyen').length
  if (grandEcran) {
    return <TableauEquipe usageIA={usageIA} laveurs={laveurs} resume={{ expediteursEnAttente: resume.expediteursEnAttente, suiviActif: resume.aRelancer !== null }} email={email} maintenant={maintenant} prospects={prospects} rappelsProspects={rappelsProspects} equipe={equipe} taches={taches} tachesActives={tachesActives} enCoursActif={enCoursActif} idees={idees} ideesActives={ideesActives} />
  }
  return (
    <EcranEquipe titre="Équipe" sousTitre="Outil interne, invisible des laveurs" retour={{ href: '/dashboard/parametres', label: 'Plus' }}>
      {equipe.length > 0 && (
        <Section titre="L’équipe">
          <CartesEquipe equipe={equipe} />
        </Section>
      )}

      <TachesEquipe taches={taches} actif={tachesActives} enCoursActif={enCoursActif} idees={idees} ideesActives={ideesActives} />

      <UtilisationEquipeIA usage={usageIA} />

      <ActiviteLaveursJour laveurs={laveurs} maintenant={maintenant} />

      <Section titre="Laveurs">
        <CarteListe>
          <Ligne label="Tous les laveurs" valeur={resume.total != null ? String(resume.total) : undefined} href="/dashboard/support/laveurs" />
          <Ligne label="À rappeler" valeur={nombre(resume.aRelancer, 'relance due', 'relances dues') ?? (resume.aRelancer === null ? 'Suivi à activer' : 'Personne')} href="/dashboard/support/laveurs?filtre=rappeler" />
          <Ligne label="Prochains paiements" valeur={prochainPaiement} href="/dashboard/support/laveurs?filtre=paiements" />
          <Ligne label="Potentiels payants" valeur={potentiels ? `${potentiels} en essai` : 'Personne'} href="/dashboard/support/laveurs?filtre=potentiels" />
          <Ligne label="Nouveaux inscrits" valeur={nombre(resume.nouveaux, 'cette semaine', 'cette semaine') ?? 'Aucun cette semaine'} href="/dashboard/support/laveurs?filtre=nouveaux" />
          <Ligne label="Parrainages" href="/dashboard/support/parrainages" />
        </CarteListe>
      </Section>

      <Section titre="Prospects">
        <CarteListe>
          <Ligne label="Prospects à trier" valeur={prospects ? (prospects.aTrier ? String(prospects.aTrier) : 'Aucune') : 'À activer'} href="/dashboard/support/prospects?filtre=trier" />
          <Ligne label="Prospects à rappeler" valeur={prospects ? (prospects.aRappeler ? `${prospects.aRappeler} aujourd’hui` : 'Personne') : undefined} href="/dashboard/support/prospects?filtre=discussion" />
          <Ligne label="Tous les prospects" valeur={prospects ? String(prospects.total) : undefined} href="/dashboard/support/prospects" />
        </CarteListe>
      </Section>

      <Section titre="À traiter">
        <CarteListe>
          <Ligne label="Questions des laveurs" href="/dashboard/support/questions" signal={<NonLus count={unreadTeamCount} />} />
          <Ligne label="Expéditeurs SMS" valeur={nombre(resume.expediteursEnAttente, 'en attente', 'en attente')} href="/dashboard/support/expediteurs" />
          <Ligne label="Notification Wash-E" valeur="Essai" href="/dashboard/support/wash-e" />
        </CarteListe>
      </Section>

      {email && <p className={`px-0.5 text-[12.5px] ${corps} text-[color:var(--v2-color-gris)]`}>Connecté en tant que {email}. L’accès au compte d’un laveur se demande depuis sa fiche.</p>}
    </EcranEquipe>
  )
}
