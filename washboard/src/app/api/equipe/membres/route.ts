import { NextRequest, NextResponse } from 'next/server'
import { errorResponse } from '@/lib/apiError'
import { requireManager } from '@/lib/requireManager'
import { genererIdentifiant, verifierNouveauMembre, MEMBRES_MAX } from '@/lib/membres'

// Les employés d'une entreprise Business. Réservé au compte manager (voir requireManager).

const COLONNES = 'id, name, login, active, created_at'

export async function GET() {
  const garde = await requireManager()
  if (!garde.ok) return garde.response
  const { admin, washerId } = garde.ctx

  const { data, error } = await admin
    .from('washer_members').select(COLONNES).eq('washer_id', washerId).order('created_at')
  // Table pas encore créée : liste vide, l'écran explique que l'équipe n'est pas encore activée.
  if (error && (error.code === '42P01' || error.code === 'PGRST205')) return NextResponse.json({ membres: [], pret: false })
  if (error) return errorResponse('equipe.membres.liste', error, { washerId })
  return NextResponse.json({ membres: data ?? [], pret: true })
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

  const { count, error: errCount } = await admin
    .from('washer_members').select('id', { count: 'exact', head: true }).eq('washer_id', washerId)
  if (errCount) {
    if (errCount.code === '42P01' || errCount.code === 'PGRST205') {
      return NextResponse.json({ error: 'La gestion d’équipe n’est pas encore activée sur WashBoard. Réessayez plus tard.' }, { status: 503 })
    }
    return errorResponse('equipe.membres.compte', errCount, { washerId })
  }
  if ((count ?? 0) >= MEMBRES_MAX) return NextResponse.json({ error: `Vous avez atteint ${MEMBRES_MAX} laveurs.` }, { status: 400 })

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
    return errorResponse('equipe.membres.insertion', errInsert, { washerId })
  }
  // L'identifiant est rendu ici ET dans la liste : le manager doit pouvoir le retrouver et le redonner.
  return NextResponse.json({ membre }, { status: 201 })
}
