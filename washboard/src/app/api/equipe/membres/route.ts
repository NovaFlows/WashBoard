import { NextRequest, NextResponse } from 'next/server'
import { errorResponse } from '@/lib/apiError'
import { requireManager } from '@/lib/requireManager'
import { genererIdentifiant, verifierNouveauMembre } from '@/lib/membres'
import { logger } from '@/lib/logger'

// Les employés d'une entreprise Business. Réservé au compte manager (voir requireManager).

const COLONNES = 'id, name, login, active, created_at'
// Avec la couleur choisie par le manager. Colonne créée par le SQL du code couleur : tant qu'il n'est pas passé, on lit sans.
const COLONNES_AVEC_COULEUR = `${COLONNES}, couleur`

export async function GET() {
  const garde = await requireManager()
  if (!garde.ok) return garde.response
  const { admin, washerId } = garde.ctx

  let { data, error }: { data: unknown[] | null; error: { code?: string } | null } = await admin
    .from('washer_members').select(COLONNES_AVEC_COULEUR).eq('washer_id', washerId).order('created_at')
  if (error && error.code === '42703') {
    ;({ data, error } = await admin.from('washer_members').select(COLONNES).eq('washer_id', washerId).order('created_at'))
  }
  // Table pas encore créée : liste vide, l'écran explique que l'équipe n'est pas encore activée.
  if (error && (error.code === '42P01' || error.code === 'PGRST205')) return NextResponse.json({ membres: [], pret: false })
  if (error) return errorResponse('equipe.membres.liste', error, { washerId })

  // Rendez-vous à venir encore attribués à chaque laveur (nombre + le prochain) : le manager est prévenu avant de
  // désactiver un laveur qui en a, et revoit ceux d'un laveur désactivé pour les réattribuer. Lecture facultative :
  // en cas d'échec, pas de compteur.
  const membres = (data ?? []) as unknown as Array<{ id: string; active: boolean }>
  const ids = membres.map(m => m.id)
  const restants = new Map<string, { nombre: number; prochain: string }>()
  if (ids.length > 0) {
    const { data: rdvs, error: errRdv } = await admin
      .from('bookings')
      .select('id, assigned_member_id')
      .eq('washer_id', washerId)
      .in('assigned_member_id', ids)
      .not('status', 'in', '(cancelled,done)')
      .gte('scheduled_at', new Date().toISOString())
      .order('scheduled_at')
      .limit(1000)
    if (errRdv) {
      if (errRdv.code !== '42703') logger.error('equipe.membres.rdv_restants', { washerId }, errRdv)
    } else {
      for (const r of (rdvs ?? []) as Array<{ id: string; assigned_member_id: string }>) {
        const courant = restants.get(r.assigned_member_id)
        restants.set(r.assigned_member_id, { nombre: (courant?.nombre ?? 0) + 1, prochain: courant?.prochain ?? r.id })
      }
    }
  }
  // Google Agenda relié ? Booléen seulement : le jeton ne sort jamais du serveur. Colonne absente = non relié.
  const relies = new Set<string>()
  const { data: jetons, error: errJetons } = await admin
    .from('washer_members').select('id, google_refresh_token').eq('washer_id', washerId).not('google_refresh_token', 'is', null)
  if (errJetons) {
    if (errJetons.code !== '42703') logger.error('equipe.membres.google', { washerId }, errJetons)
  } else {
    for (const j of (jetons ?? []) as Array<{ id: string }>) relies.add(j.id)
  }

  return NextResponse.json({
    membres: membres.map(m => ({
      ...m,
      rdvAVenir: restants.get(m.id)?.nombre ?? 0,
      prochainRdvId: restants.get(m.id)?.prochain ?? null,
      googleRelie: relies.has(m.id),
    })),
    pret: true,
  })
}

export async function POST(request: NextRequest) {
  const garde = await requireManager()
  if (!garde.ok) return garde.response
  const { admin, washerId } = garde.ctx

  const corps = await request.json().catch(() => null) as { nom?: unknown; motDePasse?: unknown } | null
  const erreur = verifierNouveauMembre(corps?.nom, corps?.motDePasse)
  if (erreur === 'nom') return NextResponse.json({ error: 'Indiquez le nom du laveur (2 à 60 caractères).' }, { status: 400 })
  if (erreur === 'mot_de_passe') return NextResponse.json({ error: 'Le mot de passe doit faire au moins 8 caractères.' }, { status: 400 })
  const nom = (corps!.nom as string).trim()
  const motDePasse = corps!.motDePasse as string

  // Quelques tentatives : l'identifiant contient 4 caractères au hasard, une collision est possible (rare).
  let login = ''
  let userId = ''
  for (let essai = 0; essai < 5 && !userId; essai++) {
    login = genererIdentifiant(nom)
    const { data, error } = await admin.auth.admin.createUser({
      email: login,
      password: motDePasse,
      email_confirm: true,
      // Marqueur non modifiable par l'utilisateur lui-même (contrairement à user_metadata).
      app_metadata: { role: 'employee', washer_id: washerId },
    })
    if (data?.user) userId = data.user.id
    else if (error && !/already|registered|exists/i.test(error.message)) return errorResponse('equipe.membres.creation_compte', error, { washerId })
  }
  if (!userId) return NextResponse.json({ error: 'Création impossible, réessayez.' }, { status: 500 })

  const { data: membre, error: errInsert } = await admin
    .from('washer_members')
    .insert({ washer_id: washerId, user_id: userId, name: nom, login })
    .select(COLONNES)
    .single()
  if (errInsert) {
    // Pas de compte orphelin : si la ligne n'a pas pu être écrite, on retire le compte de connexion.
    await admin.auth.admin.deleteUser(userId)
    if (errInsert.code === '42P01' || errInsert.code === 'PGRST205') {
      return NextResponse.json({ error: 'La gestion d’équipe n’est pas encore activée sur WashBoard. Réessayez plus tard.' }, { status: 503 })
    }
    return errorResponse('equipe.membres.insertion', errInsert, { washerId })
  }
  // L'identifiant est rendu ici ET dans la liste : le manager doit pouvoir le retrouver et le redonner.
  return NextResponse.json({ membre }, { status: 201 })
}
