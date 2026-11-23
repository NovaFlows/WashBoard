import { Suspense } from 'react'
import { contexteEmploye } from '@/lib/contexteEmploye'
import { rendezVousDeLEmploye } from '@/lib/rendezVousEmploye'
import { EmployeShell } from '@/components/employe/EmployeShell'
import { EtatEmployeBloque } from '@/components/employe/EtatEmployeBloque'
import CalendrierDashboardV2 from '@/components/dashboard/CalendrierDashboardV2'

// Agenda d'un employé (offre Business) : le calendrier du manager, en LECTURE SEULE et réduit aux rendez-vous
// qui lui sont attribués. Ni prix, ni e-mail client, ni congés, ni bouton de modification : voir `rendezVousEmploye.ts`
// (ce qui sort de la base) et `lectureSeule` dans CalendrierDashboardV2 (ce qui s'affiche).
export const dynamic = 'force-dynamic'

export default async function EmployeCalendrierPage() {
  const ctx = await contexteEmploye()
  if (ctx.etat !== 'ok') return <EtatEmployeBloque nom={ctx.membre.name} raison={ctx.etat} />

  const bookings = await rendezVousDeLEmploye(ctx.admin, ctx.membre)

  return (
    <EmployeShell nom={ctx.membre.name} entreprise={ctx.entreprise.name}>
      {/* useSearchParams (lecture de ?rdv=, depuis « Aujourd'hui ») exige une limite Suspense. */}
      <Suspense fallback={null}>
        <CalendrierDashboardV2
          lectureSeule
          bookings={bookings}
          unavailabilities={[]}
          // Un seul laveur : l'agenda d'un employé ne couvre que lui. Un chevauchement entre ses propres rendez-vous est signalé.
          teamSize={1}
          services={[]}
          categories={[]}
          // Aucune des actions qui s'en servent n'est affichée : rien de l'entreprise n'a besoin d'arriver jusqu'ici.
          washerId=""
          centreAuto={null}
          facturationPrete={false}
          googleAgendaConnecte={false}
        />
      </Suspense>
    </EmployeShell>
  )
}
