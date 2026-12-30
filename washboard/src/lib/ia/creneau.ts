import { capaciteEquipe } from '@/lib/capaciteEquipe'
import { saisieDe } from '@/lib/dateUtils'
import { plagesPourLieu } from '@/lib/horairesCentre'
import { Refus, type ContexteIA } from './socle'

// Un créneau tient-il dans le planning ? Partagé par les outils qui posent un lavage (outils.ts, outilsGestion.ts).

export type Absence = { id: string; start_date: string; end_date: string; start_time?: string | null; end_time?: string | null; label?: string | null; team_members_off?: number | null }

export async function lireAbsences(ctx: ContexteIA, du: string, au: string): Promise<Absence[]> {
  const { data, error } = await ctx.admin.from('unavailabilities').select('*').eq('washer_id', ctx.washer.id).lte('start_date', au).gte('end_date', du).order('start_date')
  if (error) throw new Error('Lecture des absences impossible')
  return (data ?? []) as Absence[]
}

/** Pourquoi ce créneau gêne, ou `null`. Pure. Les écrans du laveur montrent son planning ; ici personne ne le voit, il faut donc le dire. */
export function problemeDeCreneau(a: {
  debut: Date; dureeMinutes: number; fuseau: string; maintenant: number; capacite: number
  autres: { scheduled_at: string; ends_at?: string | null }[]; absences: Absence[]; horaires: { day_of_week: number; start_time: string; end_time: string; centre_id?: string | null }[]
}): { bloquant?: string; motif?: string } {
  const t = a.debut.getTime(), fin = t + a.dureeMinutes * 60_000
  if (!Number.isFinite(t)) return { bloquant: 'Date ou heure illisible.' }
  if (t < a.maintenant) return { bloquant: 'Ce créneau est déjà passé.' }
  const pris = a.autres.filter(b => {
    const s = new Date(b.scheduled_at).getTime(), e = b.ends_at ? new Date(b.ends_at).getTime() : s + 3_600_000
    return s < fin && e > t
  }).length
  if (pris >= a.capacite) return { motif: 'Un autre rendez-vous occupe déjà ce créneau.' }
  const d = saisieDe(a.debut, a.fuseau), f = saisieDe(new Date(fin), a.fuseau)
  const heureFin = f.date > d.date ? '24:00' : f.heure
  const absents = a.absences.filter(x => x.start_date <= d.date && x.end_date >= d.date
    && (!x.start_time || !x.end_time || (x.start_time.slice(0, 5) < heureFin && x.end_time.slice(0, 5) > d.heure)))
    .reduce((n, x) => n + Math.max(1, x.team_members_off ?? 1), 0)
  if (pris + absents >= a.capacite) return { motif: 'Le laveur a bloqué ce moment (absence ou congé).' }
  const semaine = new Date(`${d.date}T12:00:00Z`).getUTCDay()
  const ouvert = a.horaires.some(h => !h.centre_id && h.day_of_week === semaine && h.start_time.slice(0, 5) <= d.heure && h.end_time.slice(0, 5) >= heureFin)
  return ouvert ? {} : { motif: 'C’est en dehors des horaires d’ouverture du laveur.' }
}

export async function verifierCreneau(ctx: ContexteIA, debut: Date, dureeMinutes: number, sauf: string | null, force: boolean | undefined, centreId: string | null = null) {
  const t = debut.getTime()
  if (!Number.isFinite(t)) throw new Refus('Date ou heure illisible.')
  const date = saisieDe(debut, ctx.fuseau).date
  let autres = ctx.admin.from('bookings').select('scheduled_at, ends_at').eq('washer_id', ctx.washer.id).neq('status', 'cancelled')
    .gt('scheduled_at', new Date(t - 86_400_000).toISOString()).lt('scheduled_at', new Date(t + dureeMinutes * 60_000).toISOString())
  if (sauf) autres = autres.neq('id', sauf)
  const [r, h, absences, capacite] = await Promise.all([
    autres,
    ctx.admin.from('availabilities').select('day_of_week, start_time, end_time, centre_id').eq('washer_id', ctx.washer.id),
    lireAbsences(ctx, date, date), capaciteEquipe(ctx.admin, ctx.washer as never),
  ])
  if (r.error || h.error) throw new Error('Lecture du planning impossible')
  const p = problemeDeCreneau({ debut, dureeMinutes, fuseau: ctx.fuseau, maintenant: ctx.maintenant, capacite, autres: r.data ?? [], absences,
    // Un centre peut avoir ses propres horaires ; sinon, les horaires généraux.
    horaires: plagesPourLieu(h.data ?? [], centreId).map(x => ({ ...x, centre_id: null })) })
  if (p.bloquant) throw new Refus(p.bloquant)
  if (p.motif && !force) throw new Refus(`${p.motif} Rien n’a été changé. Demande au laveur s’il veut quand même continuer ; si oui, recommence avec forcer = true.`)
}
