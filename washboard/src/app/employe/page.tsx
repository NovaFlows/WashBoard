import Link from 'next/link'
import { getT, getLangue } from '@/lib/i18n/serveur'
import { contexteEmploye } from '@/lib/contexteEmploye'
import { rendezVousDeLEmploye } from '@/lib/rendezVousEmploye'
import { EmployeShell } from '@/components/employe/EmployeShell'
import { EtatEmployeBloque } from '@/components/employe/EtatEmployeBloque'
import { aujourdhuiParis, ajouterJours, jourParisDe } from '@/lib/chiffresPeriode'
import { addonsDuration, effectiveDuration } from '@/lib/pricing'
import { nomsPrestations } from '@/lib/detailRendezVous'
import { villeDepuisAdresse } from '@/lib/adresse'
import type { Booking } from '@/components/dashboard/calendrierTypes'

// Tableau de bord d'un employé d'une entreprise Business : sa journée, ce qui l'attend demain et les jours suivants.
// LECTURE SEULE, uniquement les rendez-vous qui lui sont attribués — aucune donnée de l'entreprise (facturation, clients,
// réglages, prix) n'est lue ici. Voir `contexteEmploye` (accès) et `rendezVousEmploye` (ce qui sort de la base).
export const dynamic = 'force-dynamic'

const FUSEAU = 'Europe/Paris'
const COULEUR_STATUT: Record<Booking['status'], string> = {
  pending: 'var(--v2-color-ambre)',
  confirmed: 'var(--v2-color-vert)',
  done: 'var(--v2-color-gris)',
  cancelled: 'var(--v2-color-rouge)',
}
const LIBELLE_STATUT: Record<Booking['status'], string> = {
  pending: 'En attente',
  confirmed: 'Confirmé',
  done: 'Terminé',
  cancelled: 'Annulé',
}
/** Jours à venir listés sous « Aujourd'hui » (hors aujourd'hui). */
const PROCHAINS_MAX = 6

function fin(b: Booking): Date {
  const duree = effectiveDuration((b.services?.duration_minutes ?? 60) + addonsDuration(b.selected_addons), b.vehicle_count)
  return new Date(new Date(b.scheduled_at).getTime() + duree * 60_000)
}

export default async function EmployePage({ searchParams }: { searchParams: Promise<{ google?: string }> }) {
  const ctx = await contexteEmploye()
  if (ctx.etat !== 'ok') return <EtatEmployeBloque nom={ctx.membre.name} raison={ctx.etat} />
  const { admin, membre, entreprise } = ctx

  const t = await getT()
  const langue = await getLangue()
  const { google: issueGoogle } = await searchParams

  // Google Agenda de l'employé : relié ou non (le jeton ne quitte jamais le serveur). Colonne absente = « pas relié ».
  const { data: ficheGoogle } = await admin.from('washer_members').select('google_refresh_token').eq('id', membre.id).maybeSingle()
  const googleRelie = !!(ficheGoogle as { google_refresh_token?: string | null } | null)?.google_refresh_token
  const messageGoogle = issueGoogle === 'ok' ? t('Google Agenda connecté.')
    : issueGoogle === 'sans-jeton' ? t('Google n’a pas renvoyé d’autorisation durable. Réessayez.')
    : issueGoogle === 'erreur' ? t('La connexion à Google Agenda a échoué. Réessayez.') : null

  const tous = await rendezVousDeLEmploye(admin, membre)
  const actifs = tous.filter(b => b.status !== 'cancelled')
  const aujourdhui = aujourdhuiParis()
  const demain = ajouterJours(aujourdhui, 1)
  const finSemaine = ajouterJours(aujourdhui, 6)
  const jourDe = (b: Booking) => jourParisDe(b.scheduled_at) ?? ''

  const duJour = actifs.filter(b => jourDe(b) === aujourdhui)
  const prochains = actifs.filter(b => jourDe(b) > aujourdhui).slice(0, PROCHAINS_MAX)
  const nbDemain = actifs.filter(b => jourDe(b) === demain).length
  const nbSemaine = actifs.filter(b => jourDe(b) >= aujourdhui && jourDe(b) <= finSemaine && b.status !== 'done').length

  const heure = new Intl.DateTimeFormat(langue, { timeZone: FUSEAU, hour: '2-digit', minute: '2-digit' })
  const jourLong = new Intl.DateTimeFormat(langue, { timeZone: FUSEAU, weekday: 'long', day: 'numeric', month: 'long' })
  const jourCourt = new Intl.DateTimeFormat(langue, { timeZone: FUSEAU, weekday: 'short', day: 'numeric', month: 'short' })

  const carte = (b: Booking, avecJour: boolean) => {
    const ville = b.lieu === 'centre' ? t('Centre auto') : villeDepuisAdresse(b.address)
    const prestation = nomsPrestations(b).join(' + ')
    return (
      <li key={b.id} className="rounded-[var(--v2-radius-carte)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)]">
        <Link href={`/employe/calendrier?rdv=${b.id}`} className="block px-4 py-3.5">
          <span className="flex items-baseline justify-between gap-3">
            <span className="text-[15px] font-semibold tabular-nums">
              {avecJour && <span className="mr-2 capitalize text-[color:var(--v2-color-gris)]">{jourCourt.format(new Date(b.scheduled_at))}</span>}
              {heure.format(new Date(b.scheduled_at))} – {heure.format(fin(b))}
            </span>
            <span className="flex shrink-0 items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: COULEUR_STATUT[b.status] }}>
              <span className="h-[7px] w-[7px] rounded-full" style={{ background: COULEUR_STATUT[b.status] }} aria-hidden />
              {t(LIBELLE_STATUT[b.status])}
            </span>
          </span>
          <span className="mt-1 block text-[15px]">{b.client_name}</span>
          {prestation && <span className="block text-[13px] text-[color:var(--v2-color-gris)]">{prestation}</span>}
          {(ville || b.address) && (
            <span className="mt-0.5 block truncate text-[13px] text-[color:var(--v2-color-gris)]">{b.lieu === 'centre' ? ville : (b.address || ville)}</span>
          )}
        </Link>
        {b.client_phone && (
          <div className="border-t border-[color:var(--v2-filet)] px-4 py-2">
            <a href={`tel:${b.client_phone}`} className="text-[13px] font-semibold text-[color:var(--v2-color-accent)]">
              {t('Appeler')} · {b.client_phone}
            </a>
          </div>
        )}
      </li>
    )
  }

  const tuile = (valeur: number, libelle: string) => (
    <div className="rounded-[var(--v2-radius-carte)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] px-4 py-3">
      <p className="text-[26px] font-bold leading-none tabular-nums">{valeur}</p>
      <p className="mt-1.5 text-[12.5px] text-[color:var(--v2-color-gris)]">{libelle}</p>
    </div>
  )

  // Vue du jour : une grille horaire (heure de Paris), les rendez-vous simultanés côte à côte.
  const PX_HEURE = 64
  const minutesParis = (d: Date) => {
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: FUSEAU, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d)
    return Number(p.find(x => x.type === 'hour')?.value ?? 0) * 60 + Number(p.find(x => x.type === 'minute')?.value ?? 0)
  }
  const blocs = duJour.map(b => {
    const debut = minutesParis(new Date(b.scheduled_at))
    return { b, debut, fin: Math.max(debut + 30, debut + Math.round((fin(b).getTime() - new Date(b.scheduled_at).getTime()) / 60_000)) }
  })
  const heureMin = Math.min(8, ...blocs.map(x => Math.floor(x.debut / 60)))
  const heureMax = Math.min(24, Math.max(19, ...blocs.map(x => Math.ceil(x.fin / 60))))
  const finsParVoie: number[] = []
  const placés = blocs.map(x => {
    let voie = finsParVoie.findIndex(f => f <= x.debut)
    if (voie === -1) voie = finsParVoie.length
    finsParVoie[voie] = x.fin
    return { ...x, voie }
  })
  const nbVoies = Math.max(1, finsParVoie.length)

  const vueDuJour = (
    <section aria-label={t('Vue du jour')} className="max-lg:order-first">
      <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-wide text-[color:var(--v2-color-gris)]">{t('Vue du jour')}</h2>
      <div className="overflow-hidden rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)]">
        {duJour.length === 0 && (
          <p className="border-b border-[color:var(--v2-filet)] px-4 py-3 text-[14px] text-[color:var(--v2-color-gris)]">{t('Aucun rendez-vous aujourd’hui.')}</p>
        )}
        <div className="relative" style={{ height: (heureMax - heureMin) * PX_HEURE }}>
          {Array.from({ length: heureMax - heureMin }, (_, i) => (
            <div key={i} className="absolute inset-x-0 flex border-t border-[color:var(--v2-filet)]" style={{ top: i * PX_HEURE }}>
              <span className="w-12 shrink-0 px-2 pt-1 text-right text-[11px] tabular-nums text-[color:var(--v2-color-gris)]">{String(heureMin + i).padStart(2, '0')}:00</span>
            </div>
          ))}
          {placés.map(({ b, debut, fin: f, voie }) => (
            <Link
              key={b.id}
              href={`/employe/calendrier?rdv=${b.id}`}
              className="absolute overflow-hidden rounded-lg border px-2 py-1 text-[12px] leading-tight"
              style={{
                top: ((debut - heureMin * 60) / 60) * PX_HEURE + 1,
                height: Math.max(28, ((f - debut) / 60) * PX_HEURE - 2),
                left: `calc(3rem + (100% - 3.25rem) * ${voie / nbVoies})`,
                width: `calc((100% - 3.25rem) / ${nbVoies} - 2px)`,
                borderColor: COULEUR_STATUT[b.status],
                background: `color-mix(in srgb, ${COULEUR_STATUT[b.status]} 12%, var(--v2-color-surface))`,
              }}
            >
              <span className="block truncate font-semibold">{heure.format(new Date(b.scheduled_at))} · {b.client_name}</span>
              <span className="block truncate text-[color:var(--v2-color-gris)]">{nomsPrestations(b).join(' + ')}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  )

  return (
    <EmployeShell nom={membre.name} entreprise={entreprise.name}>
      <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_400px]">
       <div className="min-w-0 space-y-7">
        <div>
          <h1 className="text-[22px] font-bold">{t('Aujourd’hui')}</h1>
          <p className="mt-1 text-[13px] capitalize text-[color:var(--v2-color-gris)]">{jourLong.format(new Date())}</p>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {tuile(duJour.length, t('Aujourd’hui'))}
          {tuile(nbDemain, t('Demain'))}
          {tuile(nbSemaine, t('7 prochains jours'))}
        </div>

        {prochains.length > 0 && (
          <section aria-label={t('À venir')}>
            <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-wide text-[color:var(--v2-color-gris)]">{t('À venir')}</h2>
            <ul className="space-y-3">{prochains.map(b => carte(b, true))}</ul>
          </section>
        )}

        {tous.length === 0 && (
          <p className="text-[13.5px] text-[color:var(--v2-color-gris)]">{t('Votre responsable vous attribuera des rendez-vous ici.')}</p>
        )}

        <section className="rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-4" aria-label={t('Google Agenda')}>
          <p className="font-semibold">{t('Google Agenda')}</p>
          <p className="mt-1 text-sm text-[color:var(--v2-color-gris)]">
            {googleRelie
              ? t('Connecté : vos rendez-vous confirmés s’ajoutent à votre agenda Google.')
              : t('Pas connecté : reliez votre agenda Google pour y retrouver vos rendez-vous.')}
          </p>
          {messageGoogle && <p className="mt-2 text-sm font-medium" role="status">{messageGoogle}</p>}
          {googleRelie ? (
            <form action="/api/employe/google-agenda" method="POST" className="mt-3">
              <button type="submit" className="text-sm font-semibold text-red-700 dark:text-red-400">{t('Déconnecter')}</button>
            </form>
          ) : (
            <a href="/api/auth/google-calendar" className="mt-3 inline-block rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900">
              {t('Connecter mon Google Agenda')}
            </a>
          )}
        </section>
       </div>
       {vueDuJour}
      </div>
    </EmployeShell>
  )
}
