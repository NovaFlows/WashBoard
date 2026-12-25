// Les rendez-vous déjà posés dans le Google Agenda du laveur (rendez-vous médical, école, etc.) rendent le laveur
// indisponible sur la page de réservation. Avant, la synchronisation ne marchait que dans un sens (WashBoard → Google) :
// un client pouvait réserver par-dessus. Ici, la logique sans appel réseau : qui est concerné, et comment un événement
// Google devient un blocage horaire du même format que les absences saisies dans WashBoard (`DayUnavailability`).
//
// Aucun titre, lieu ni participant ne sort d'ici : seulement des jours et des heures.

import { COMPTES_ESSAI } from '@/lib/comptesEssai'
import type { DayUnavailability } from '@/lib/slots'

/** Comptes pour lesquels la lecture est ouverte. Essai demandé par Alexandre le 2026-12-14 : d'abord AutoNett seul, car
 *  un blocage à tort fait perdre des réservations. Pour ouvrir à tous : remplacer par `true` dans `lectureGoogleOuverte`. */
const SLUGS_ESSAI_LECTURE_GOOGLE: readonly string[] = COMPTES_ESSAI

export function lectureGoogleOuverte(slug: string | null | undefined): boolean {
  return SLUGS_ESSAI_LECTURE_GOOGLE.includes(slug ?? '')
}

/** Ce que l'on garde d'un événement Google (champs de `events.list`). */
export type EvenementGoogle = {
  id?: string | null
  status?: string | null
  transparency?: string | null
  eventType?: string | null
  start?: { dateTime?: string | null; date?: string | null } | null
  end?: { dateTime?: string | null; date?: string | null } | null
}

const JOURS_MAX_PAR_EVENEMENT = 31

function partiesLocales(ms: number, fuseau: string): { date: string; minutes: number } {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: fuseau, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  })
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map(x => [x.type, x.value]))
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) }
}

function jourSuivant(date: string): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

function heure(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** Des événements Google aux plages bloquées (heure locale du laveur).
 *
 *  Ignorés, volontairement : les événements « disponible » (transparents), annulés, ceux sur toute la journée (un
 *  anniversaire ou un jour férié ne doit pas fermer la page ; les vrais congés se saisissent dans WashBoard), les
 *  rendez-vous que WashBoard a lui-même créés (`idsIgnores` : ils comptent déjà comme réservations) et les entrées
 *  automatiques (anniversaires, lieu de travail).
 *
 *  Un événement sur plusieurs jours est découpé jour par jour. `team_members_off: 1` : c'est une personne qui est prise,
 *  pas toute l'équipe. */
export function blocagesDepuisEvenements(
  evenements: EvenementGoogle[],
  fuseau: string,
  idsIgnores: ReadonlySet<string> = new Set(),
): DayUnavailability[] {
  const blocages: DayUnavailability[] = []
  for (const e of evenements) {
    if (e.status === 'cancelled' || e.transparency === 'transparent') continue
    if (e.eventType === 'birthday' || e.eventType === 'workingLocation') continue
    if (e.id && idsIgnores.has(e.id)) continue
    const debut = e.start?.dateTime ? Date.parse(e.start.dateTime) : NaN
    const fin = e.end?.dateTime ? Date.parse(e.end.dateTime) : NaN
    if (!Number.isFinite(debut) || !Number.isFinite(fin) || fin <= debut) continue

    const d = partiesLocales(debut, fuseau)
    const f = partiesLocales(fin, fuseau)
    let jour = d.date
    for (let i = 0; i < JOURS_MAX_PAR_EVENEMENT && jour <= f.date; i++, jour = jourSuivant(jour)) {
      const de = jour === d.date ? d.minutes : 0
      const a = jour === f.date ? f.minutes : 24 * 60
      if (a <= de) continue
      blocages.push({ start_date: jour, end_date: jour, start_time: heure(de), end_time: heure(a), team_members_off: 1 })
    }
  }
  return blocages
}
