import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { jetonEncoreFrais } from '@/lib/sessionSupabase'
import { COOKIE_ACCES_SUPPORT, accesSupportTermine } from '@/lib/lienSupport'
import { COOKIE_LANGUE, detecterLangue } from '@/lib/i18n/langues'
import { cheminInterne, estCheminInterne, estPageVitrine } from '@/lib/vitrine'

// Rafraîchissement de la session à chaque requête.
//
// Pourquoi ce fichier existe : un jeton d'accès Supabase ne vit qu'une heure.
// Sans rien pour le renouveler côté serveur, un laveur qui rouvrait WashBoard
// le lendemain était renvoyé vers la page de connexion — alors que son jeton
// de rafraîchissement, lui, était toujours valable. Le rendu serveur lisait
// simplement un cookie périmé et concluait « pas connecté ».
//
// C'est particulièrement visible depuis l'application installée sur le
// téléphone : on s'attend à la retrouver ouverte, comme n'importe quelle app.
//
// `getUser()` renouvelle le jeton quand il a expiré ; il reste à réécrire les
// cookies dans la réponse, sinon le navigateur garde les anciens et
// l'opération recommence à chaque page.
//
// Ce fichier ne sert pas de garde : chaque page du tableau de bord vérifie
// déjà l'accès de son côté. Y ajouter une garde ferait deux endroits à tenir
// d'accord, et le premier oubli ouvrirait une page privée. Sa seule
// redirection va dans l'autre sens : un laveur déjà connecté qui arrive sur
// /login est renvoyé au tableau de bord (voir plus bas).
//
// ⚠️ En Next.js 16, `middleware.ts` est déprécié et renommé `proxy.ts`
// (même comportement, autre nom de fichier et de fonction exportée).

export async function proxy(request: NextRequest) {
  // Site public pré-calculé : même choix de langue qu'avant (choix de la personne, robots en
  // français, langue du navigateur, pays), puis la version prête de cette langue. L'adresse vue
  // par le visiteur et par Google ne change pas. Aucune session à rafraîchir sur ces pages.
  const chemin = request.nextUrl.pathname
  if (estCheminInterne(chemin)) {
    const introuvable = request.nextUrl.clone()
    introuvable.pathname = '/page-introuvable'
    return NextResponse.rewrite(introuvable)
  }
  if (estPageVitrine(chemin)) {
    const langue = detecterLangue({
      cookie: request.cookies.get(COOKIE_LANGUE)?.value,
      acceptLanguage: request.headers.get('accept-language'),
      pays: request.headers.get('x-vercel-ip-country'),
      userAgent: request.headers.get('user-agent'),
    })
    const cible = request.nextUrl.clone()
    cible.pathname = cheminInterne(chemin, langue)
    return NextResponse.rewrite(cible)
  }

  let response = NextResponse.next({ request })

  // Sans cookie de session, il n'y a rien à rafraîchir : une page de
  // réservation client ou un appel d'API public n'en portent aucun. Cela évite
  // un aller-retour vers Supabase qui, mesuré sur la suite de tests, rendait
  // l'ensemble du site environ cinq fois plus lent.
  const cookies = request.cookies.getAll()
  const aUneSession = cookies.some(c => c.name.startsWith('sb-'))
  if (!aUneSession) return response

  // Navigateur du support dont l'heure d'accès accordée par le laveur est passée : la session
  // est fermée chez Supabase, puis retour à la connexion (lib/lienSupport, audit 2026-11-30, F13).
  const acces = request.cookies.get(COOKIE_ACCES_SUPPORT)?.value
  if (acces && accesSupportTermine(acces, Date.now())) return fermerAccesSupport(request)

  // Jeton encore valable un bon moment : il n'y a rien à renouveler, donc rien
  // à demander à Supabase. `getUser()` part sur le réseau à chaque appel, même
  // pour un jeton qui expire dans cinquante minutes — un aller-retour de 300 à
  // 900 ms depuis les fonctions Vercel, ajouté à chaque page du tableau de
  // bord. L'échéance est déjà dans le cookie : voir `lib/sessionSupabase`, qui
  // renvoie `false` au moindre doute et nous ramène alors ici.
  //
  // /login est volontairement exclu : c'est la seule page dont le comportement
  // dépend du RÉSULTAT de l'appel, pas seulement du renouvellement. Un jeton
  // d'apparence fraîche mais révoqué entre-temps (déconnexion depuis un autre
  // appareil) y renverrait vers /dashboard, qui renverrait vers /login : une
  // boucle. Le coût est nul, on ne s'y connecte qu'une fois.
  if (request.nextUrl.pathname !== '/login' && jetonEncoreFrais(cookies, Date.now())) {
    return response
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          // Les cookies vont dans la requête (pour le rendu qui suit) ET dans
          // la réponse (pour que le navigateur les conserve).
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Un échec ici ne doit jamais empêcher la page de s'afficher : sans réseau
  // vers Supabase, mieux vaut servir la page et laisser la garde de la page
  // décider, plutôt que de renvoyer une erreur sur tout le site.
  let connecte = false
  try {
    const { data: { user } } = await supabase.auth.getUser()
    connecte = !!user
  } catch {
    // Session non rafraîchie : la page appliquera sa propre règle.
  }

  // Déjà connecté sur /login : retour au tableau de bord. Une page qui renvoie
  // vers la connexion sur un simple raté de lecture se rattrape ainsi toute
  // seule, au lieu de faire croire au laveur qu'il a été déconnecté et de lui
  // faire retaper son mot de passe. Les cookies qui viennent d'être
  // renouvelés suivent la redirection, sinon ils seraient perdus.
  if (connecte && request.nextUrl.pathname === '/login') {
    const cible = request.nextUrl.clone()
    cible.pathname = '/dashboard'
    cible.search = ''
    const redirection = NextResponse.redirect(cible)
    response.cookies.getAll().forEach(c => redirection.cookies.set(c))
    return redirection
  }

  return response
}

async function fermerAccesSupport(request: NextRequest): Promise<NextResponse> {
  const cible = request.nextUrl.clone()
  cible.pathname = '/login'
  cible.search = ''
  const redirection = NextResponse.redirect(cible)
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => redirection.cookies.set(name, value, options))
        },
      },
    },
  )
  try {
    await supabase.auth.signOut({ scope: 'local' })
  } catch {
    // Les cookies de session sont effacés ci-dessous quoi qu'il arrive.
  }
  request.cookies.getAll()
    .filter(c => c.name.startsWith('sb-') || c.name === COOKIE_ACCES_SUPPORT)
    .forEach(c => redirection.cookies.set(c.name, '', { path: '/', maxAge: 0 }))
  return redirection
}

export const config = {
  // Uniquement les PAGES qui lisent une session laveur.
  //
  // `/api/:path*` en était volontairement retiré le 2026-09-04 : l'affichage
  // d'un écran déclenche la navigation PUIS plusieurs appels d'API, tous en
  // même temps. Chacun passait alors ici et tentait son propre
  // rafraîchissement. Or Supabase fait tourner le jeton de rafraîchissement :
  // le premier appel réussit et invalide le jeton, les suivants arrivent avec
  // un jeton déjà consommé et perdent la session. D'où des reconnexions
  // répétées, particulièrement visibles depuis l'application installée, qui
  // ouvre le tableau de bord d'un coup.
  //
  // Les routes d'API n'en ont pas besoin : elles créent leur propre client
  // Supabase, qui sait rafraîchir et écrire les cookies de son côté.
  //
  // Le blog, la landing et les pages de réservation client ne portent aucune
  // session : les y faire passer n'ajouterait que de la latence.
  matcher: [
    '/dashboard/:path*',
    '/login',
    '/signup',
    '/onboarding',
    '/employe',
    '/employe/:path*',
    // Site public pré-calculé (lib/vitrine.ts) : choix de la langue uniquement, sans session.
    '/',
    '/blog',
    '/blog/:path*',
    '/cgv',
    '/confidentialite',
    '/mentions-legales',
    '/logiciel-lavage-auto',
    '/logiciel-detailing',
    '/logiciel-lavage-auto-outre-mer',
    '/logiciel-nettoyage-canape',
    '/logiciel-services-a-domicile',
    '/meilleur-logiciel-lavage-auto',
    '/facturation-laveur-auto',
    '/optimisation-tournee-lavage-auto',
    '/vitrine',
    '/vitrine/:path*',
  ],
}
