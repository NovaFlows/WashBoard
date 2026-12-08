import { getT } from '@/lib/i18n/serveur'
import { contexteEmploye } from '@/lib/contexteEmploye'
import { rendezVousDeLEmploye } from '@/lib/rendezVousEmploye'
import { EmployeShell } from '@/components/employe/EmployeShell'
import { EtatEmployeBloque } from '@/components/employe/EtatEmployeBloque'
import AccueilV2 from '@/components/dashboard/AccueilV2'
import { aujourdhuiParis, ajouterJours, jourParisDe } from '@/lib/chiffresPeriode'
import { semaineAccueil } from '@/lib/semaineAccueil'

// Tableau de bord d'un employé d'une entreprise Business : l'accueil du manager (AccueilV2, mode `employe`), réduit à SES
// rendez-vous — le prochain, la suite de la journée, demain, la semaine, ensuite. Aucune donnée de l'entreprise (prix,
// chiffres, clients, réglages) : voir `contexteEmploye` (accès) et `rendezVousEmploye` (ce qui sort de la base).
export const dynamic = 'force-dynamic'

/** Rendez-vous « Ensuite » : les suivants après aujourd'hui. */
const PROCHAINS_MAX = 3

export default async function EmployePage({ searchParams }: { searchParams: Promise<{ google?: string }> }) {
  const ctx = await contexteEmploye()
  if (ctx.etat !== 'ok') return <EtatEmployeBloque nom={ctx.membre.name} raison={ctx.etat} />
  const { admin, membre, entreprise } = ctx

  const t = await getT()
  const { google: issueGoogle } = await searchParams

  // Google Agenda de l'employé : relié ou non (le jeton ne quitte jamais le serveur). Colonne absente = « pas relié ».
  const { data: ficheGoogle } = await admin.from('washer_members').select('google_refresh_token').eq('id', membre.id).maybeSingle()
  const googleRelie = !!(ficheGoogle as { google_refresh_token?: string | null } | null)?.google_refresh_token
  const messageGoogle = issueGoogle === 'ok' ? t('Google Agenda connecté.')
    : issueGoogle === 'sans-jeton' ? t('Google n’a pas renvoyé d’autorisation durable. Réessayez.')
    : issueGoogle === 'erreur' ? t('La connexion à Google Agenda a échoué. Réessayez.') : null

  const tous = await rendezVousDeLEmploye(admin, membre)
  const aujourdhui = aujourdhuiParis()
  const demainStr = ajouterJours(aujourdhui, 1)
  const jourDe = (iso: string) => jourParisDe(iso) ?? ''

  // Comme pour le manager : ce qui reste à faire (ni terminé, ni annulé), trié par heure.
  const aFaire = tous.filter(b => b.status === 'pending' || b.status === 'confirmed')
  const rdvAujourdhui = aFaire.filter(b => jourDe(b.scheduled_at) === aujourdhui)
  const rdvProchains = aFaire.filter(b => jourDe(b.scheduled_at) > aujourdhui).slice(0, PROCHAINS_MAX)
  const rdvDemain = aFaire.filter(b => jourDe(b.scheduled_at) === demainStr)
  const journeeCommencee = tous.some(b => b.status === 'done' && jourDe(b.scheduled_at) === aujourdhui)
  const semaine = semaineAccueil(tous.map(b => ({ id: b.id, scheduled_at: b.scheduled_at, status: b.status })), aujourdhui, null)

  return (
    <EmployeShell nom={membre.name} entreprise={entreprise.name}>
      <AccueilV2
        employe
        demarrage={null}
        rdvAujourdhui={rdvAujourdhui}
        rdvProchains={rdvProchains}
        // Les demandes à confirmer, les plafonds et les chiffres de l'entreprise sont l'affaire du manager.
        aConfirmer={[]}
        verrouillees={[]}
        offreDeblocage=""
        journeeCommencee={journeeCommencee}
        dateDuJour={aujourdhui}
        widgets={['upcoming']}
        stats={null}
        clients={null}
        trafic={null}
        prestationTop={null}
        zone={null}
        jauge={{ utilisees: 0, quota: null, offre: 'business' }}
        semaine={semaine}
        rdvDemain={rdvDemain}
        demainStr={demainStr}
        configurationIncomplete={false}
        nomLaveur={membre.name}
      />

      {/* Même largeur que la colonne de gauche de l'accueil (la colonne de droite fait 340 px + 26 px d'écart). */}
      <section className="mb-6 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-4 lg:max-w-[calc(100%-366px)]" aria-label={t('Google Agenda')}>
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
    </EmployeShell>
  )
}
