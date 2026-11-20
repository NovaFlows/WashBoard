import { describe, it, expect } from 'vitest'
import {
  generateSlots, countOverlaps, countConflicts, isSlotInWindows,
  isSlotFeasible, effectiveTeamSize, capaciteCreneau, dureeIncompatible, joursDureeIncompatible,
  slotEstPasse, derniereLocalisation, debutCreneauIso,
} from './slots'
import { instantParis } from './dateUtils'

// Jour civil fixe ; les heures sont celles de Paris (horaires du laveur), quel
// que soit le fuseau de la machine qui exécute les tests (UTC en CI).
const date = new Date(2026, 0, 15)
const iso = (h: number, m = 0) => new Date(instantParis(2026, 1, 15, h, m)).toISOString()
const ms  = (h: number, m = 0) => instantParis(2026, 1, 15, h, m)

// ─────────────────────────────────────────────────────────────────────────
describe('generateSlots — génération de créneaux', () => {
  it('génère par pas de 30 min en gardant ceux qui tiennent avant la fin', () => {
    expect(generateSlots('08:00', '10:00', 60)).toEqual(['08:00', '08:30', '09:00'])
  })
  it('le dernier créneau peut finir pile à l’heure de fermeture', () => {
    expect(generateSlots('08:00', '09:00', 60)).toEqual(['08:00'])     // 08:00→09:00 pile
    expect(generateSlots('08:00', '09:30', 90)).toEqual(['08:00'])     // 08:00→09:30 pile
  })
  it('renvoie vide si la durée ne tient pas', () => {
    expect(generateSlots('08:00', '08:30', 60)).toEqual([])
    expect(generateSlots('10:00', '10:00', 30)).toEqual([])
  })
  it('respecte un pas personnalisé', () => {
    expect(generateSlots('08:00', '10:00', 30, 60)).toEqual(['08:00', '09:00'])
  })
  it('pas plus petit que la durée → créneaux qui se recouvrent au départ', () => {
    expect(generateSlots('08:00', '09:30', 60, 30)).toEqual(['08:00', '08:30'])
  })
})

// ─────────────────────────────────────────────────────────────────────────
describe('countOverlaps — chevauchement avec la capacité', () => {
  it('compte une réservation qui chevauche', () => {
    expect(countOverlaps('10:00', date, 60, [{ scheduled_at: iso(10, 30), durationMin: 30 }])).toBe(1)
  })
  it('back-to-back : un RDV qui finit pile au début du créneau ne compte PAS', () => {
    expect(countOverlaps('10:00', date, 60, [{ scheduled_at: iso(9, 0), durationMin: 60 }])).toBe(0) // 09:00→10:00
  })
  it('un RDV qui commence pile à la fin du créneau ne compte PAS', () => {
    expect(countOverlaps('10:00', date, 60, [{ scheduled_at: iso(11, 0), durationMin: 60 }])).toBe(0) // 11:00→12:00
  })
  it('RDV entièrement inclus dans le créneau', () => {
    expect(countOverlaps('10:00', date, 120, [{ scheduled_at: iso(10, 30), durationMin: 30 }])).toBe(1)
  })
  it('RDV qui englobe le créneau', () => {
    expect(countOverlaps('10:30', date, 30, [{ scheduled_at: iso(10, 0), durationMin: 120 }])).toBe(1)
  })
  it('compte plusieurs chevauchements', () => {
    expect(countOverlaps('10:00', date, 60, [
      { scheduled_at: iso(10, 0), durationMin: 60 },
      { scheduled_at: iso(10, 30), durationMin: 60 },
      { scheduled_at: iso(12, 0), durationMin: 60 }, // pas de chevauchement
    ])).toBe(2)
  })
  it('aucune réservation → 0', () => {
    expect(countOverlaps('10:00', date, 60, [])).toBe(0)
  })
})

// ─────────────────────────────────────────────────────────────────────────
describe('countConflicts — barrière serveur anti-double-réservation', () => {
  it('détecte un conflit de chevauchement', () => {
    expect(countConflicts(ms(10, 0), ms(11, 0), [{ startMs: ms(10, 30), durationMin: 60 }])).toBe(1)
  })
  it('back-to-back autorisé (bornes qui se touchent)', () => {
    expect(countConflicts(ms(10, 0), ms(11, 0), [{ startMs: ms(11, 0), durationMin: 60 }])).toBe(0)
    expect(countConflicts(ms(10, 0), ms(11, 0), [{ startMs: ms(9, 0), durationMin: 60 }])).toBe(0)
  })
  it('REPRO BUG PROD : RDV 11:00 (210 min) en conflit avec un nouveau 12:00 (180 min)', () => {
    // existant 11:00→14:30, nouveau 12:00→15:00 → doit être détecté comme conflit
    expect(countConflicts(ms(12, 0), ms(15, 0), [{ startMs: ms(11, 0), durationMin: 210 }])).toBe(1)
  })
  it('compte plusieurs conflits', () => {
    expect(countConflicts(ms(10, 0), ms(13, 0), [
      { startMs: ms(9, 0), durationMin: 120 },  // 09:00→11:00 chevauche
      { startMs: ms(12, 0), durationMin: 30 },   // 12:00→12:30 chevauche
      { startMs: ms(13, 0), durationMin: 60 },   // 13:00→14:00 back-to-back, pas de conflit
    ])).toBe(2)
  })
  it('aucun RDV → 0', () => {
    expect(countConflicts(ms(10, 0), ms(11, 0), [])).toBe(0)
  })

  // Données RÉELLES du bug prod (timestamps UTC exacts, indépendants du fuseau)
  it('REPRO PROD (timestamps réels) : Manon 12:00 (180 min) vs POUILLY 11:00 (210 min) → conflit', () => {
    const pouilly11 = { startMs: Date.parse('2026-07-01T09:00:00Z'), durationMin: 210 } // 11:00→14:30 Paris
    const manonStart = Date.parse('2026-07-01T10:00:00Z')                                 // 12:00 Paris
    const manonEnd   = manonStart + 180 * 60_000                                          // 15:00 Paris
    expect(countConflicts(manonStart, manonEnd, [pouilly11])).toBe(1) // doit être bloqué
  })
})

// ─────────────────────────────────────────────────────────────────────────
describe('effectiveTeamSize — capacité un jour donné', () => {
  const dayStr = '2026-01-15'
  it('sans absence → nombre de laveurs', () => {
    expect(effectiveTeamSize(2, [], dayStr)).toBe(2)
  })
  it('absence couvrant le jour → capacité réduite', () => {
    expect(effectiveTeamSize(3, [{ start_date: '2026-01-10', end_date: '2026-01-20', team_members_off: 1 }], dayStr)).toBe(2)
  })
  it('toute l’équipe absente → 0 (jamais négatif)', () => {
    expect(effectiveTeamSize(1, [{ start_date: dayStr, end_date: dayStr, team_members_off: 1 }], dayStr)).toBe(0)
    expect(effectiveTeamSize(2, [{ start_date: dayStr, end_date: dayStr, team_members_off: 5 }], dayStr)).toBe(0)
  })
  it('absence hors du jour → capacité pleine', () => {
    expect(effectiveTeamSize(1, [{ start_date: '2026-02-01', end_date: '2026-02-05', team_members_off: 1 }], dayStr)).toBe(1)
  })
  it('bornes inclusives (premier et dernier jour de l’absence)', () => {
    const u = [{ start_date: '2026-01-15', end_date: '2026-01-16', team_members_off: 1 }]
    expect(effectiveTeamSize(1, u, '2026-01-15')).toBe(0)
    expect(effectiveTeamSize(1, u, '2026-01-16')).toBe(0)
    expect(effectiveTeamSize(1, u, '2026-01-17')).toBe(1)
  })
  it('team_members_off par défaut = 1 si absent', () => {
    expect(effectiveTeamSize(2, [{ start_date: dayStr, end_date: dayStr }], dayStr)).toBe(1)
  })
})

describe('plage horaire bloquée — lundi 8h-12h (vitres pour une entreprise)', () => {
  const lundi = '2026-11-09'
  const vitres = [{ start_date: lundi, end_date: lundi, team_members_off: 1, start_time: '08:00:00', end_time: '12:00:00' }]
  it('la journée reste ouverte à la réservation', () => {
    expect(effectiveTeamSize(1, vitres, lundi)).toBe(1)
  })
  it('aucun créneau qui chevauche 8h-12h', () => {
    expect(capaciteCreneau(1, vitres, lundi, '08:00', 60)).toBe(0)
    expect(capaciteCreneau(1, vitres, lundi, '11:30', 60)).toBe(0)
    // 7h + 2h déborde sur la plage
    expect(capaciteCreneau(1, vitres, lundi, '07:00', 120)).toBe(0)
  })
  it('bornes exclusives : fini à 8h ou commencé à 12h, c’est libre', () => {
    expect(capaciteCreneau(1, vitres, lundi, '07:00', 60)).toBe(1)
    expect(capaciteCreneau(1, vitres, lundi, '12:00', 90)).toBe(1)
  })
  it('les autres jours ne changent pas', () => {
    expect(capaciteCreneau(1, vitres, '2026-11-16', '09:00', 60)).toBe(1)
  })
  it('équipe : un laveur pris sur la plage, les autres restent réservables', () => {
    expect(capaciteCreneau(2, vitres, lundi, '09:00', 60)).toBe(1)
  })
  it('absences cumulées : jamais un rendez-vous de trop', () => {
    const conges = [...vitres, { start_date: lundi, end_date: lundi, team_members_off: 1 }]
    expect(capaciteCreneau(2, conges, lundi, '09:00', 60)).toBe(0)
    expect(capaciteCreneau(2, conges, lundi, '14:00', 60)).toBe(1)
  })
  it('deux journées entières qui se recouvrent : la première compte, comme l’agenda', () => {
    const conges = [
      { start_date: '2026-11-01', end_date: '2026-11-10', team_members_off: 1 },
      { start_date: lundi, end_date: lundi, team_members_off: 1 },
    ]
    expect(effectiveTeamSize(3, conges, lundi)).toBe(2)
  })
  it('sans heures (avant la migration) : toute la journée, comme avant', () => {
    const journee = [{ start_date: lundi, end_date: lundi, team_members_off: 1, start_time: null, end_time: null }]
    expect(capaciteCreneau(1, journee, lundi, '14:00', 60)).toBe(0)
  })
})

// ─────────────────────────────────────────────────────────────────────────
describe('isSlotInWindows — créneaux optimisés', () => {
  const win = [{ start: iso(9, 0), end: iso(11, 0) }]
  it('créneau dans la fenêtre', () => expect(isSlotInWindows('10:00', date, win)).toBe(true))
  it('créneau hors fenêtre', () => expect(isSlotInWindows('12:00', date, win)).toBe(false))
  it('bornes inclusives', () => {
    expect(isSlotInWindows('09:00', date, win)).toBe(true)
    expect(isSlotInWindows('11:00', date, win)).toBe(true)
  })
  it('aucune fenêtre → false', () => expect(isSlotInWindows('10:00', date, [])).toBe(false))
})

// ─────────────────────────────────────────────────────────────────────────
describe('dureeIncompatible — la durée ne rentre nulle part (bug PistaClean 19/09)', () => {
  it('vrai quand aucune plage ne peut contenir la durée', () => {
    // 17h-20h = 3h de plage, prestation à 3h30 (option comprise) : ne rentre jamais.
    expect(dureeIncompatible([{ start_time: '17:00', end_time: '20:00' }], 210)).toBe(true)
  })
  it('faux dès qu\'une plage suffit', () => {
    expect(dureeIncompatible([
      { start_time: '17:00', end_time: '20:00' },
      { start_time: '08:00', end_time: '12:00' },
    ], 210)).toBe(false)
  })
  it('faux quand la durée tient pile', () => {
    expect(dureeIncompatible([{ start_time: '17:00', end_time: '20:00' }], 180)).toBe(false)
  })
  it('aucune plage ce jour-là → faux (c\'est un jour fermé, pas une durée trop longue)', () => {
    expect(dureeIncompatible([], 210)).toBe(false)
  })
})

// ─────────────────────────────────────────────────────────────────────────
describe('joursDureeIncompatible — quels jours précisément (laveur avec des horaires inégaux)', () => {
  // Lundi (1) : 3h de dispo. Mardi (2) : 8h de dispo.
  const dispos = [
    { day_of_week: 1, start_time: '09:00', end_time: '12:00' },
    { day_of_week: 2, start_time: '08:00', end_time: '16:00' },
  ]

  it('un jour trop court reste signalé même si un autre jour convient très bien', () => {
    // Prestation 2h de base, 3h30 options comprises : passe le mardi, jamais le lundi.
    expect(joursDureeIncompatible(dispos, 120, 210)).toEqual([
      { day_of_week: 1, memeSansOptions: false },
    ])
  })

  it('distingue « trop long même sans option » de « trop long seulement avec »', () => {
    // 3h30 de base : ne rentre même pas le lundi sans la moindre option.
    expect(joursDureeIncompatible(dispos, 210, 210)).toEqual([
      { day_of_week: 1, memeSansOptions: true },
    ])
  })

  it('rien à signaler si tout rentre partout', () => {
    expect(joursDureeIncompatible(dispos, 60, 90)).toEqual([])
  })

  it('un jour absent de la liste n\'apparaît jamais dans le résultat (fermé, pas trop long)', () => {
    // Seul le mardi (2) a une disponibilité déclarée ; le lundi (1), absent de
    // la liste, ne doit jamais être signalé — même avec une durée énorme.
    expect(joursDureeIncompatible([{ day_of_week: 2, start_time: '08:00', end_time: '16:00' }], 60, 600))
      .toEqual([{ day_of_week: 2, memeSansOptions: false }])
  })

  it('plusieurs jours en défaut, triés par jour', () => {
    const troisJours = [
      { day_of_week: 5, start_time: '09:00', end_time: '12:00' },
      { day_of_week: 1, start_time: '09:00', end_time: '12:00' },
      { day_of_week: 2, start_time: '09:00', end_time: '12:00' },
    ]
    expect(joursDureeIncompatible(troisJours, 120, 210).map(j => j.day_of_week)).toEqual([1, 2, 5])
  })

  it('plusieurs plages le même jour : une seule suffisante suffit à ne pas signaler ce jour', () => {
    const deuxPlagesLundi = [
      { day_of_week: 1, start_time: '08:00', end_time: '10:00' },  // 2h, trop court
      { day_of_week: 1, start_time: '14:00', end_time: '18:00' },  // 4h, suffit
    ]
    expect(joursDureeIncompatible(deuxPlagesLundi, 120, 210)).toEqual([])
  })
})

// ─────────────────────────────────────────────────────────────────────────
describe('isSlotFeasible — plusieurs laveurs', () => {
  const chevauche = { start: iso(12, 0), end: iso(13, 0), travelToNew: 1500, travelFromNew: 1500 }
  const autre = { start: iso(12, 0), end: iso(13, 30), travelToNew: 1500, travelFromNew: 1500 }

  it('un seul laveur : un créneau qui chevauche un rendez-vous reste refusé (comportement inchangé)', () => {
    expect(isSlotFeasible('12:00', date, 45, [chevauche])).toBe(false)
    expect(isSlotFeasible('12:00', date, 45, [chevauche], 1)).toBe(false)
  })

  it('deux laveurs : un rendez-vous déjà pris laisse l’autre laveur libre', () => {
    expect(isSlotFeasible('12:00', date, 45, [chevauche], 2)).toBe(true)
  })

  it('deux laveurs, deux rendez-vous qui gênent : plus personne de libre', () => {
    expect(isSlotFeasible('12:00', date, 45, [chevauche, autre], 2)).toBe(false)
  })

  it('trois laveurs : deux rendez-vous gênants laissent encore un laveur', () => {
    expect(isSlotFeasible('12:00', date, 45, [chevauche, autre], 3)).toBe(true)
  })

  it('un rendez-vous éloigné qui ne gêne personne n’est pas compté', () => {
    const loin = { start: iso(18, 0), end: iso(18, 45), travelToNew: 600, travelFromNew: 600 }
    expect(isSlotFeasible('12:00', date, 45, [chevauche, loin], 2)).toBe(true)
  })

  it('nombre de laveurs absurde (0) : traité comme un seul laveur', () => {
    expect(isSlotFeasible('12:00', date, 45, [chevauche], 0)).toBe(false)
  })
})

describe('isSlotFeasible — temps de trajet entre RDV', () => {
  it('toujours faisable sans contrainte', () => {
    expect(isSlotFeasible('10:00', date, 60, [])).toBe(true)
  })
  it('RDV avant : faisable si le trajet rentre dans l’écart', () => {
    const before = { start: iso(9, 0), end: iso(9, 30), travelToNew: 600, travelFromNew: 0 } // 10 min, écart 30 min
    expect(isSlotFeasible('10:00', date, 60, [before])).toBe(true)
  })
  it('RDV avant : infaisable si le trajet dépasse l’écart', () => {
    const tight = { start: iso(9, 0), end: iso(9, 30), travelToNew: 3600, travelFromNew: 0 } // 60 min > 30 min
    expect(isSlotFeasible('10:00', date, 60, [tight])).toBe(false)
  })
  it('trajet pile égal à l’écart → faisable (<=)', () => {
    const exact = { start: iso(9, 0), end: iso(9, 30), travelToNew: 1800, travelFromNew: 0 } // 30 min == écart
    expect(isSlotFeasible('10:00', date, 60, [exact])).toBe(true)
  })
  it('RDV après : prend en compte le trajet depuis le nouveau client', () => {
    // nouveau 10:00→11:00, RDV après à 11:15 ; trajet 600s (10 min) → 11:00+10=11:10 <= 11:15 OK
    const okAfter = { start: iso(11, 15), end: iso(12, 0), travelToNew: 0, travelFromNew: 600 }
    expect(isSlotFeasible('10:00', date, 60, [okAfter])).toBe(true)
    // trajet 1200s (20 min) → 11:20 > 11:15 → infaisable
    const koAfter = { start: iso(11, 15), end: iso(12, 0), travelToNew: 0, travelFromNew: 1200 }
    expect(isSlotFeasible('10:00', date, 60, [koAfter])).toBe(false)
  })
  it('infaisable si un RDV chevauche directement', () => {
    const clash = { start: iso(10, 15), end: iso(10, 45), travelToNew: 0, travelFromNew: 0 }
    expect(isSlotFeasible('10:00', date, 60, [clash])).toBe(false)
  })
  it('RDV avant ET après (encadré) : faisable seulement si les deux trajets rentrent', () => {
    const around = [
      { start: iso(9, 0), end: iso(9, 30), travelToNew: 600, travelFromNew: 0 },   // avant, OK
      { start: iso(11, 30), end: iso(12, 0), travelToNew: 0, travelFromNew: 600 },  // après, OK
    ]
    expect(isSlotFeasible('10:00', date, 60, around)).toBe(true)
  })
})

// ─────────────────────────────────────────────────────────────────────────
describe('slotEstPasse — réservation le jour même', () => {
  it('un créneau avant maintenant est passé', () => {
    expect(slotEstPasse('10:00', date, ms(10, 30))).toBe(true)
  })
  it('un créneau après maintenant n’est pas passé', () => {
    expect(slotEstPasse('10:00', date, ms(9, 30))).toBe(false)
  })
  it('pile à l’instant présent → passé (<=)', () => {
    expect(slotEstPasse('10:00', date, ms(10, 0))).toBe(true)
  })
})

// ─────────────────────────────────────────────────────────────────────────
describe('derniereLocalisation — position du laveur pour le jour même', () => {
  it('sans rendez-vous ni adresse de départ, position inconnue', () => {
    expect(derniereLocalisation([], ms(14, 0), null)).toBeNull()
  })
  it('sans rendez-vous terminé, retombe sur l’adresse de départ', () => {
    expect(derniereLocalisation([], ms(14, 0), '1 rue de Paris')).toEqual({ address: '1 rue de Paris' })
  })
  it('un rendez-vous du matin déjà terminé prime sur l’adresse de départ', () => {
    const bookings = [{ scheduled_at: iso(9, 0), durationMin: 60, address: 'Chez le premier client' }] // 9h-10h
    expect(derniereLocalisation(bookings, ms(14, 0), '1 rue de Paris')).toEqual({ address: 'Chez le premier client' })
  })
  it('un rendez-vous pas encore terminé est ignoré (déjà une contrainte réelle ailleurs)', () => {
    const bookings = [{ scheduled_at: iso(13, 30), durationMin: 60, address: 'Chez le client en cours' }] // 13h30-14h30
    expect(derniereLocalisation(bookings, ms(14, 0), '1 rue de Paris')).toEqual({ address: '1 rue de Paris' })
  })
  it('plusieurs rendez-vous terminés : garde le plus récent', () => {
    const bookings = [
      { scheduled_at: iso(8, 0),  durationMin: 60, address: 'Premier client' },  // 8h-9h
      { scheduled_at: iso(10, 0), durationMin: 60, address: 'Deuxième client' }, // 10h-11h
    ]
    expect(derniereLocalisation(bookings, ms(12, 0), '1 rue de Paris')).toEqual({ address: 'Deuxième client' })
  })
})

// ─────────────────────────────────────────────────────────────────────────
// Incident du 2026-10-18 : la page de réservation construisait l'heure dans le
// fuseau de l'appareil. En UTC, le créneau « 17:00 » partait à 19:00 heure de
// Paris et le serveur le refusait (hors horaires). Ces tests passent quel que
// soit le fuseau de la machine ; pour reproduire la CI : TZ=UTC npx vitest run.
describe('heure envoyée pour un créneau — toujours celle de Paris', () => {
  it('l’été, « 17:00 » part à 15:00 UTC (Paris = UTC+2)', () => {
    expect(debutCreneauIso('17:00', new Date(2026, 9, 18))).toBe('2026-10-18T15:00:00.000Z')
  })

  it('l’hiver, « 17:00 » part à 16:00 UTC (Paris = UTC+1)', () => {
    expect(debutCreneauIso('17:00', new Date(2026, 11, 10))).toBe('2026-12-10T16:00:00.000Z')
  })

  it('le jour du passage à l’heure d’hiver, avant et après 3 h', () => {
    // 25 octobre 2026 : à 3 h, on revient à 2 h.
    expect(debutCreneauIso('01:00', new Date(2026, 9, 25))).toBe('2026-10-24T23:00:00.000Z')
    expect(debutCreneauIso('09:00', new Date(2026, 9, 25))).toBe('2026-10-25T08:00:00.000Z')
  })

  it('le jour du passage à l’heure d’été', () => {
    // 29 mars 2026 : à 2 h, on passe à 3 h.
    expect(debutCreneauIso('09:00', new Date(2026, 2, 29))).toBe('2026-03-29T07:00:00.000Z')
  })

  it('un créneau de 17:00 est passé à 18:40 heure de Paris, même vu d’une machine en UTC', () => {
    // 16:40 UTC le 18 octobre = 18:40 à Paris : c'est l'heure de la CI qui échouait.
    const maintenant = Date.UTC(2026, 9, 18, 16, 40)
    expect(slotEstPasse('17:00', new Date(2026, 9, 18), maintenant)).toBe(true)
    expect(slotEstPasse('19:00', new Date(2026, 9, 18), maintenant)).toBe(false)
  })
})
