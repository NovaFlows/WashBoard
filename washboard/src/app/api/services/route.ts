import { optionsAvecDescriptionsNettoyees } from '@/lib/optionsRubriques'
import { identifiantsCentresAcceptables, identifiantsCentresValides } from '@/lib/centreAuto'
import { heuresDebutAcceptables, heuresDebutValides } from '@/lib/heuresPrestation'
import { NextRequest, NextResponse } from 'next/server'
import { errorResponse } from '@/lib/apiError'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { logger } from '@/lib/logger'
import { estReservable, ERREUR_SANS_TYPE, dureeValide, ERREUR_DUREE_MAX, lireDureesParType } from '@/lib/prestation'
import { quotaPrestations, quotaDepasse, PLAN_LABELS, planEffectif } from '@/lib/plan'
import { compterPrestationsActives } from '@/lib/compterPrestations'
import { corpsJson, requeteInvalide } from '@/lib/corpsJson'

export async function POST(request: NextRequest) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const { data: washer, error: errWasher } = await supabase
    .from('washers')
    .select('id, plan, grandfathered, slug, created_at, subscription_status, trial_ends_at, subscription_ends_at, pro_offert_jusqu_au')
    .eq('user_id', user.id).single()

  if (errWasher) logger.error('services.washer.read_failed', {}, errWasher)
  if (!washer) return NextResponse.json({ error: 'Profil introuvable' }, { status: 404 })

  // ── Taille du catalogue selon l'offre ───────────────────────────────────
  //
  // Seule la CRÉATION est plafonnée. Un laveur qui rétrograde garde ses
  // prestations existantes et peut continuer à les modifier : lui en effacer
  // parce qu'il a changé d'offre casserait ses réservations en cours.
  const plafondCatalogue = quotaPrestations(washer)
  if (plafondCatalogue !== null) {
    // Seules les prestations ACTIVES occupent une place : celles mises en
    // veille sont conservées mais invisibles, elles ne consomment rien.
    const { count, error: errCount } = await compterPrestationsActives(supabase, washer.id)

    // Un comptage illisible refuse : sans le nombre, le plafond ne veut plus
    // rien dire, et laisser passer reviendrait à le supprimer en silence.
    if (errCount) {
      logger.error('services.count.read_failed', { washerId: washer.id }, errCount)
      return NextResponse.json(
        { error: 'Impossible de vérifier votre catalogue. Merci de réessayer dans un instant.' },
        { status: 503 },
      )
    }

    if (quotaDepasse(plafondCatalogue, count ?? 0)) {
      return NextResponse.json(
        {
          error: `L’offre ${PLAN_LABELS[planEffectif(washer)]} est limitée à ${plafondCatalogue} prestations. Passez à l’offre Starter pour un catalogue illimité.`,
          quota: { plafond: plafondCatalogue, utilisees: count ?? 0 },
        },
        { status: 403 },
      )
    }
  }

  const corps = await corpsJson(request)
  if (!corps) return requeteInvalide()
  const { name, description, price, duration_minutes, vehicle_types, vehicle_price_overrides, vehicle_duration_overrides, addons, category_id, lieu_adapte, lieu_restreint, heures_debut, centres_ids } = corps
  if (typeof name !== 'string' || !name.trim() || price === undefined || !Number.isFinite(Number(price)) || !duration_minutes
    || (description != null && typeof description !== 'string')) {
    return NextResponse.json({ error: 'Champs requis manquants' }, { status: 400 })
  }
  if (!estReservable({ vehicle_types })) {
    return NextResponse.json({ error: ERREUR_SANS_TYPE }, { status: 400 })
  }
  if (!dureeValide(Number(duration_minutes))) {
    return NextResponse.json({ error: ERREUR_DUREE_MAX }, { status: 400 })
  }

  const dureesParType = lireDureesParType(vehicle_duration_overrides)
  if (dureesParType === null) {
    return NextResponse.json({ error: ERREUR_DUREE_MAX }, { status: 400 })
  }

  if (lieu_adapte !== undefined && typeof lieu_adapte !== 'boolean') {
    return NextResponse.json({ error: 'Valeur invalide pour « Prévenir le client »' }, { status: 400 })
  }

  if (lieu_restreint !== undefined && lieu_restreint !== null && lieu_restreint !== 'domicile' && lieu_restreint !== 'centre') {
    return NextResponse.json({ error: 'Lieu de la prestation invalide' }, { status: 400 })
  }

  if (!identifiantsCentresAcceptables(centres_ids)) {
    return NextResponse.json({ error: 'Centres invalides' }, { status: 400 })
  }
  if (!heuresDebutAcceptables(heures_debut)) {
    return NextResponse.json({ error: 'Heures de début invalides' }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('services')
    .insert({
      washer_id: washer.id,
      category_id: category_id ?? null,
      name: name.trim(),
      description: description?.trim() || null,
      price: Number(price),
      duration_minutes: Number(duration_minutes),
      vehicle_types: vehicle_types ?? [],
      vehicle_price_overrides: vehicle_price_overrides ?? {},
      addons: Array.isArray(addons) ? optionsAvecDescriptionsNettoyees(addons) : [],
      // Clé absente = non envoyée : une base sans la colonne accepte encore la création.
      ...(vehicle_duration_overrides === undefined ? {} : { vehicle_duration_overrides: dureesParType }),
      ...(lieu_adapte === undefined ? {} : { lieu_adapte }),
      // Seulement quand il est posé : sans le SQL, la colonne n'existe pas encore.
      ...(lieu_restreint ? { lieu_restreint } : {}),
      // Seulement quand il y a des heures : sans le SQL, la colonne n'existe pas encore.
      ...(identifiantsCentresValides(centres_ids) ? { centres_ids: identifiantsCentresValides(centres_ids) } : {}),
      ...(heuresDebutValides(heures_debut) ? { heures_debut: heuresDebutValides(heures_debut) } : {}),
    })
    .select()
    .single()

  if (error) return errorResponse('services.post.db', error)
  return NextResponse.json({ data })
}
