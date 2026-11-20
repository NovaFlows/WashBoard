import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getT, getLangue } from '@/lib/i18n/serveur'
import { membreDuUtilisateur } from '@/lib/membres'
import { logger } from '@/lib/logger'
import { aComptesEmployes } from '@/lib/plan'

// Agenda d'un employé d'une entreprise Business (tranche 1 du multi-laveurs) : LECTURE SEULE, uniquement les
// rendez-vous qui lui sont attribués. Aucune donnée de l'entreprise (facturation, clients, réglages) n'est lue ici.
// Les lectures passent par le client admin et sont filtrées sur le washer_id ET le membre du compte connecté,
// jamais sur une valeur venue de l'URL.
export const dynamic = 'force-dynamic'

const FUSEAU = 'Europe/Paris'

type Rdv = {
  id: string
  scheduled_at: string
  ends_at: string | null
  client_name: string
  client_phone: string | null
  address: string | null
  status: string
  services: { name: string } | { name: string }[] | null
}

/** Depuis le début de la journée (heure de Paris approximée à 6 h en arrière : aucun rendez-vous du jour ne saute). */
function debutAgenda(): string {
  return new Date(Date.now() - 6 * 3600_000).toISOString()
}

function nomPrestation(s: Rdv['services']): string {
  return Array.isArray(s) ? (s[0]?.name ?? '') : (s?.name ?? '')
}

export default async function EmployePage({ searchParams }: { searchParams: Promise<{ google?: string }> }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = createAdminClient()
  const membre = await membreDuUtilisateur(admin, user.id)
  // Pas un employé : le tableau de bord décide (manager) ou renvoie vers la connexion.
  if (!membre) redirect('/dashboard')

  const t = await getT()
  const langue = await getLangue()
  const { google: issueGoogle } = await searchParams

  const sortie = (
    <form action="/api/auth/logout" method="POST" className="mt-8">
      <button type="submit" className="text-sm font-semibold text-red-700 dark:text-red-400">{t('Déconnexion')}</button>
    </form>
  )

  if (!membre.active) {
    return (
      <main className="mx-auto max-w-xl px-4 py-10 text-zinc-900 dark:text-zinc-100">
        <h1 className="text-2xl font-bold">{t('Mon agenda')}</h1>
        <p className="mt-4 text-zinc-600 dark:text-zinc-400">{t('Ce compte est désactivé. Contactez votre responsable.')}</p>
        {sortie}
      </main>
    )
  }

  const { data: entreprise } = await admin
    .from('washers')
    .select('name, plan, grandfathered, subscription_status, trial_ends_at, subscription_ends_at, account_status')
    .eq('id', membre.washer_id).maybeSingle()

  // L'entreprise n'a plus le multi-laveurs (retour sur une autre offre) ou son compte n'est plus actif
  // (désactivé, suppression en cours) : plus aucune donnée client n'est montrée à ses laveurs.
  const actif = !!entreprise && (!entreprise.account_status || entreprise.account_status === 'active')
  if (!actif || !aComptesEmployes(entreprise)) {
    return (
      <main className="mx-auto max-w-xl px-4 py-10 text-zinc-900 dark:text-zinc-100">
        <h1 className="text-2xl font-bold">{t('Mon agenda')}</h1>
        <p className="mt-4 text-zinc-600 dark:text-zinc-400">{t('Votre agenda n’est plus disponible. Contactez votre responsable.')}</p>
        {sortie}
      </main>
    )
  }

  // Google Agenda de l'employé : relié ou non (le jeton ne quitte jamais le serveur). Colonne absente = « pas relié ».
  const { data: ficheGoogle } = await admin.from('washer_members').select('google_refresh_token').eq('id', membre.id).maybeSingle()
  const googleRelie = !!(ficheGoogle as { google_refresh_token?: string | null } | null)?.google_refresh_token
  const messageGoogle = issueGoogle === 'ok' ? t('Google Agenda connecté.')
    : issueGoogle === 'sans-jeton' ? t('Google n’a pas renvoyé d’autorisation durable. Réessayez.')
    : issueGoogle === 'erreur' ? t('La connexion à Google Agenda a échoué. Réessayez.') : null

  const depuis = debutAgenda()
  const { data, error } = await admin
    .from('bookings')
    .select('id, scheduled_at, ends_at, client_name, client_phone, address, status, services(name)')
    .eq('washer_id', membre.washer_id)
    .eq('assigned_member_id', membre.id)
    .gte('scheduled_at', depuis)
    .neq('status', 'cancelled')
    .order('scheduled_at')
    .limit(200)
  // Colonne d'attribution pas encore créée (SQL de la tranche 2) : agenda vide, pas d'erreur affichée.
  if (error && error.code !== '42703') logger.error('employe.agenda.lecture', { membreId: membre.id }, error)
  const rdvs = (error ? [] : (data ?? [])) as unknown as Rdv[]

  const jour = new Intl.DateTimeFormat(langue, { timeZone: FUSEAU, weekday: 'long', day: 'numeric', month: 'long' })
  const heure = new Intl.DateTimeFormat(langue, { timeZone: FUSEAU, hour: '2-digit', minute: '2-digit' })
  const parJour = new Map<string, Rdv[]>()
  for (const r of rdvs) {
    const cle = jour.format(new Date(r.scheduled_at))
    parJour.set(cle, [...(parJour.get(cle) ?? []), r])
  }

  return (
    <main className="mx-auto max-w-xl px-4 py-10 text-zinc-900 dark:text-zinc-100">
      <h1 className="text-2xl font-bold">{t('Mon agenda')}</h1>
      <p className="mt-1 text-sm text-zinc-500">{membre.name}{entreprise?.name ? ` · ${entreprise.name}` : ''}</p>

      <section className="mt-5 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800" aria-label={t('Google Agenda')}>
        <p className="font-semibold">{t('Google Agenda')}</p>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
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

      {rdvs.length === 0 ? (
        <p className="mt-8 rounded-xl border border-zinc-200 p-4 text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
          {t('Aucun rendez-vous à venir. Votre responsable vous en attribuera ici.')}
        </p>
      ) : (
        [...parJour.entries()].map(([titre, liste]) => (
          <section key={titre} className="mt-8">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">{titre}</h2>
            <ul className="mt-3 space-y-3">
              {liste.map(r => (
                <li key={r.id} className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
                  <p className="font-semibold">
                    {heure.format(new Date(r.scheduled_at))}
                    {r.ends_at ? ` – ${heure.format(new Date(r.ends_at))}` : ''} · {nomPrestation(r.services)}
                  </p>
                  <p className="mt-1">{r.client_name}</p>
                  {r.address && <p className="text-sm text-zinc-600 dark:text-zinc-400">{r.address}</p>}
                  {r.client_phone && (
                    <a href={`tel:${r.client_phone}`} className="mt-1 inline-block text-sm font-medium text-blue-700 dark:text-blue-400">{r.client_phone}</a>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      {sortie}
    </main>
  )
}
