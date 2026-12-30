import { ajouterJours } from '@/lib/chiffresPeriode'
import { toDateStr } from '@/lib/dateUtils'
import { filtrerHeures } from '@/lib/heuresPrestation'
import { capaciteCreneau, countOverlaps, generateSlots, slotEstPasse, type DayUnavailability, type SlotBooking } from '@/lib/slots'

// Les heures libres, avec les mêmes règles que la page de réservation (StepSlot). Le trajet depuis le rendez-vous d'avant n'est pas compté :
// il dépend de l'adresse exacte, que la page demande au moment de réserver.

export type JourLibre = { date: string; heures: string[] }

export function heuresLibres(a: {
  du: string; au: string; aujourdhui: string; jourMeme: boolean; fuseau: string; maintenant: number; dureeMinutes: number; capacite: number
  plages: { day_of_week: number; start_time: string; end_time: string }[]; rendezVous: SlotBooking[]; absences: DayUnavailability[]; heuresDebut: string[] | null
}): JourLibre[] {
  const premier = a.jourMeme ? a.aujourdhui : ajouterJours(a.aujourdhui, 1)
  const jours: JourLibre[] = []
  for (let j = a.du < premier ? premier : a.du; j <= a.au; j = ajouterJours(j, 1)) {
    const [an, mois, jour] = j.split('-').map(Number), d = new Date(an, mois - 1, jour)
    const heures = a.plages.filter(p => p.day_of_week === d.getDay())
      .flatMap(p => filtrerHeures(generateSlots(p.start_time.slice(0, 5), p.end_time.slice(0, 5), a.dureeMinutes), a.heuresDebut))
      .filter(h => !slotEstPasse(h, d, a.maintenant, a.fuseau)
        && countOverlaps(h, d, a.dureeMinutes, a.rendezVous, a.fuseau) < capaciteCreneau(a.capacite, a.absences, toDateStr(d), h, a.dureeMinutes))
    jours.push({ date: j, heures: [...new Set(heures)].sort() })
  }
  return jours
}
