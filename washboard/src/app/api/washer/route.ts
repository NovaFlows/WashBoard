import { NextRequest, NextResponse } from 'next/server'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { errorResponse } from '@/lib/apiError'
import { getMapsApiKey } from '@/lib/googleMaps'
import { logger } from '@/lib/logger'
import { verifierFiche } from '@/lib/ficheGoogle'
import { ficheDuLien, lienAvisDeFiche } from '@/lib/lienAvis'
import { rateLimit } from '@/lib/rateLimit'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { logoDuCompte } from '@/lib/imagesLaveur'
import { notifierEquipe } from '@/lib/push'
import type { ZoneConfig } from '@/types'
import { normalizePhone } from '@/lib/phone'
import { pixelIdValide, nettoyerPixelId } from '@/lib/consentement'
import { hasFeature, couleursSiteOuvertes, requiredPlanLabel, type Feature } from '@/lib/plan'
import { TAUX_TVA, normaliserSiret, siretValide, normaliserNumeroTva, numeroTvaValide, paysDuTelephoneLaveur, identifiantValidePour, reglesPays } from '@/lib/facture'
import { widgetsValides } from '@/lib/dashboardWidgets'
import { slugValide, slugLibre } from '@/lib/slug'
import { BookingPageModeSchema } from '@/lib/bookingPageModeSchema'
import { lireCouleursSite } from '@/lib/couleursSiteSchema'
import { RAPPEL_HEURES_MAX, normaliserHeures } from '@/lib/rappelsRdv'
import { corpsJson, requeteInvalide } from '@/lib/corpsJson'
import { TABLE_CLES } from '@/lib/metaConversions'

export async function PATCH(request: NextRequest) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const corps = await corpsJson(request)
  if (!corps) return requeteInvalide()
  const {
    name, phone, slug, logo_url, welcome_message, brand_color, team_size, booking_page_mode, couleurs_site, couleurs_site_actives,
    smart_slot_enabled, smart_slot_radius_minutes, smart_slot_discount_type, smart_slot_discount_value,
    reservation_jour_meme, silhouettes_vehicules, silhouettes_couleur, plusieurs_prestations, recherche_voiture, demander_type_vehicule, besoin_prise, besoin_eau, demandes_devis,
    travel_fee_tiers, base_address, travel_fee_mode, background_theme, website_url, google_place_id,
    meta_pixel_id,
    review_enabled, review_delay_hours, google_review_url, review_channel, sms_sender,
    followup_enabled, followup_delay_days, followup_message,
    rappel_rdv_actif, rappel_rdv_heures,
    zone_config, dashboard_widgets,
    facture_nom_legal, facture_siret, facture_adresse, facture_regime_tva, facture_taux_tva, facture_numero_tva,
    facture_statut, facture_forme_juridique, facture_capital, facture_immatriculation,
    facture_prochain_numero,
  } = corps

  // ── Validations ──────────────────────────────────────────────────────────
  if (booking_page_mode !== undefined && !BookingPageModeSchema.safeParse(booking_page_mode).success) {
    return NextResponse.json({ error: 'Choix de page invalide' }, { status: 400 })
  }
  if (couleurs_site !== undefined && couleurs_site !== null && !lireCouleursSite(couleurs_site)) {
    return NextResponse.json({ error: 'Couleurs invalides' }, { status: 400 })
  }
  if (couleurs_site_actives !== undefined && typeof couleurs_site_actives !== 'boolean') {
    return NextResponse.json({ error: 'Choix invalide' }, { status: 400 })
  }
  if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
    return NextResponse.json({ error: "Le nom de l'entreprise est requis" }, { status: 400 })
  }
  // Le téléphone est normalisé ici comme à l'inscription : sans ça, un laveur
  // pourrait ressaisir son numéro sous une autre forme (« +33612345678 » au
  // lieu de « 0612345678 ») et créer un second compte avec le même numéro —
  // la contrainte d'unicité ne verrait pas les deux écritures comme identiques.
  let telephoneNormalise: string | null = null
  if (phone !== undefined && String(phone).trim()) {
    telephoneNormalise = normalizePhone(phone)
    if (!telephoneNormalise) {
      return NextResponse.json(
        { error: 'Numéro de téléphone invalide (format attendu : 06 12 34 56 78)' },
        { status: 400 },
      )
    }
  }
  // Depuis le 2026-11-10, un numéro ne change plus par cette route : il se change dans Mon profil,
  // avec un code reçu par SMS sur le nouveau numéro (`POST /api/washer/telephone`). Sans cela,
  // n'importe qui aurait contourné la vérification faite à l'inscription. Renvoyer le numéro
  // actuel reste permis : l'ancien formulaire du site l'envoie avec chaque enregistrement.
  if (telephoneNormalise !== null) {
    const { data: actuel, error: erreurActuel } = await createAdminClient().from('washers').select('phone').eq('user_id', user.id).single()
    if (erreurActuel) return errorResponse('washer.patch.telephone_illisible', erreurActuel, { userId: user.id })
    const numeroActuel = normalizePhone((actuel as { phone?: string | null } | null)?.phone)
    if (telephoneNormalise !== numeroActuel) {
      return NextResponse.json(
        { error: 'Le numéro se change depuis Mon profil, avec un code reçu par SMS sur le nouveau numéro.' },
        { status: 400 },
      )
    }
  }

  // ── Pixel Meta ──────────────────────────────────────────────────────────
  // Quinze ou seize chiffres. Vérifié ici ET par une contrainte en base : un
  // identifiant invalide ne casse rien de visible, il fait juste échouer la
  // mesure en silence — la panne la plus coûteuse, celle qu'on ne découvre
  // qu'en cherchant pourquoi les chiffres sont vides depuis des semaines.
  //
  // Une chaîne vide EFFACE le Pixel, elle ne le met pas à vide : c'est ainsi
  // que le laveur le retire, et la page redevient exactement ce qu'elle était,
  // sans bandeau ni script tiers.
  let pixelNettoye: string | null = null
  if (meta_pixel_id !== undefined) {
    pixelNettoye = nettoyerPixelId(meta_pixel_id)
    if (pixelNettoye !== null && !pixelIdValide(pixelNettoye)) {
      return NextResponse.json(
        { error: 'Identifiant de Pixel Meta invalide : il compte 15 ou 16 chiffres.' },
        { status: 400 },
      )
    }
  }

  // ── ID de fiche Google ──────────────────────────────────────────────────
  // Vu en pratique : le lien Google Maps complet collé à la place de
  // l'identifiant court qu'il contient (les deux se ressemblent, se trouvent
  // au même endroit). Google n'y voit qu'un `place_id` invalide et refuse
  // l'appel sans un mot (`INVALID_REQUEST`, lib/googleReviews.ts) — la note
  // disparaît simplement, sans que rien ne dise pourquoi. Un vrai identifiant
  // ne contient jamais « :// » ni d'espace ; un lien, presque toujours les deux.
  let placeIdNettoye: string | null = null
  if (google_place_id !== undefined) {
    placeIdNettoye = google_place_id?.trim() || null
    if (placeIdNettoye && (/:\/\//.test(placeIdNettoye) || /\s/.test(placeIdNettoye))) {
      return NextResponse.json(
        { error: 'Ceci ressemble à un lien Google Maps, pas à un identifiant de fiche. Collez uniquement l’identifiant (ex. ChIJN1t_tDeuEmsRUsoyG83frY4).' },
        { status: 400 },
      )
    }
  }

  // Plan réel du laveur, lu en base — jamais déduit de ce que le navigateur
  // envoie. Sans ce contrôle, un compte Essentiel activait les relances
  // automatiques et le multi-laveurs par un simple appel à cette route, et
  // consommait des SMS facturés à WashBoard sans jamais passer au plan Pro.
  // Signalé par un audit externe le 2026-09-05.
  const { data: profil, error: profilError } = await supabase
    .from('washers')
    .select('name, phone, plan, grandfathered, slug, created_at, subscription_status, trial_ends_at, subscription_ends_at, pro_offert_jusqu_au, facture_prochain_numero, sms_sender, sms_sender_statut, google_place_id, google_review_url')
    .eq('user_id', user.id).single()

  if (profilError || !profil) {
    // Sans certitude sur le plan, on ne débloque rien : laisser passer
    // reviendrait à offrir le Pro dès qu'une lecture échoue.
    logger.error('washer.plan_read_failed', { userId: user.id }, profilError)
    return NextResponse.json({ error: 'Profil introuvable' }, { status: 404 })
  }

  // Fiche Google contrôlée avant d'être enregistrée. Un identifiant inchangé passe : l'ancien formulaire le renvoie
  // avec chaque enregistrement.
  if (placeIdNettoye && placeIdNettoye !== profil.google_place_id) {
    if (!rateLimit(`fiche-google-verif:${user.id}`, 10, 10 * 60_000).ok) {
      return NextResponse.json({ error: 'Trop d’essais en peu de temps. Réessayez dans quelques minutes.' }, { status: 429 })
    }
    const verdict = await verifierFiche(placeIdNettoye)
    if (verdict !== 'ok') {
      return NextResponse.json(
        verdict === 'panne'
          ? { error: 'Google ne répond pas pour le moment. Réessayez dans un instant.' }
          : { error: 'Google ne reconnaît pas cette fiche. Cherchez votre entreprise par son nom dans « Ma note Google ».' },
        { status: verdict === 'panne' ? 502 : 400 },
      )
    }
  }

  // Le nom ne dit plus « Pro » : depuis la grille 2026, le palier requis
  // dépend de la fonctionnalité (Starter, Pro ou Business) et c'est
  // `requiredPlanLabel` qui le nomme.
  const refuserOffre = (fonctionnalite: Feature) =>
    NextResponse.json(
      { error: `Cette option est réservée au plan ${requiredPlanLabel(fonctionnalite)}.` },
      { status: 403 },
    )

  // Plusieurs laveurs simultanés : réservé à l'offre Business (MIN_PLAN.multi_laveurs).
  if (team_size !== undefined && Number(team_size) > 1 && !hasFeature(profil, 'multi_laveurs')) {
    return refuserOffre('multi_laveurs')
  }
  // Relances automatiques : réservées au Pro. Seule l'ACTIVATION est bloquée —
  // un laveur qui rétrograde doit pouvoir les désactiver.
  if (followup_enabled === true && !hasFeature(profil, 'followup')) {
    return refuserOffre('followup')
  }
  // Demande d'avis par SMS : même règle.
  if ((review_channel === 'sms' || review_channel === 'both') && !hasFeature(profil, 'avis_sms')) {
    return refuserOffre('avis_sms')
  }
  // Demande d'avis Google, quel que soit le canal.
  if (review_enabled === true && !hasFeature(profil, 'avis_email')) {
    return refuserOffre('avis_email')
  }
  // Créneaux intelligents (regroupement géographique + remise).
  if (smart_slot_enabled === true && !hasFeature(profil, 'creneaux_intelligents')) {
    return refuserOffre('creneaux_intelligents')
  }
  // Paliers en minutes OU en km, jamais les deux : un même trajet serait facturé deux fois.
  if (Array.isArray(travel_fee_tiers)
    && travel_fee_tiers.some((t: { max_km?: unknown }) => t?.max_km != null)
    && travel_fee_tiers.some((t: { max_minutes?: unknown }) => t?.max_minutes != null)) {
    return NextResponse.json({ error: 'Les paliers doivent être tous en minutes ou tous en km.' }, { status: 400 })
  }
  // Frais de déplacement : seule la mise en place de paliers est réservée.
  // Les vider reste possible à tout moment, y compris après une rétrogradation.
  if (Array.isArray(travel_fee_tiers) && travel_fee_tiers.length > 0
    && !hasFeature(profil, 'frais_deplacement')) {
    return refuserOffre('frais_deplacement')
  }
  // Identité visuelle de la page de réservation. La condition porte sur une
  // valeur NON VIDE : retirer son logo ou revenir au thème par défaut doit
  // rester possible sans payer.
  const veutPersonnaliser =
    (logo_url !== undefined && !!String(logo_url ?? '').trim()) ||
    (brand_color !== undefined && !!brand_color) ||
    (background_theme !== undefined && !!background_theme)
  if (veutPersonnaliser && !hasFeature(profil, 'page_personnalisee')) {
    return refuserOffre('page_personnalisee')
  }
  // Couleurs du site sur la page par défaut (Pro) : seule la mise en place ou l'ACTIVATION est bloquée, un laveur qui rétrograde
  // doit pouvoir éteindre l'option ou vider ses couleurs.
  if (((couleurs_site !== undefined && couleurs_site !== null) || couleurs_site_actives === true) && !couleursSiteOuvertes(profil)) {
    return refuserOffre('couleurs_site')
  }
  // Mentions légales portées sur les factures : renseigner son SIRET, sa TVA
  // ou sa forme juridique n'a de sens que si l'on peut émettre des factures.
  const veutFacturer = [
    facture_nom_legal, facture_siret, facture_adresse, facture_regime_tva,
    facture_taux_tva, facture_numero_tva, facture_statut, facture_forme_juridique,
    facture_capital, facture_immatriculation, facture_prochain_numero,
  ].some(v => v !== undefined)
  if (veutFacturer && !hasFeature(profil, 'facturation')) {
    return refuserOffre('facturation')
  }

  const updates: Record<string, unknown> = {}
  // Le choix du parcours est ouvert à tous ; les réglages payants conservent
  // leurs contrôles d'offre ci-dessus. Aucun autre réglage n'est effacé.
  if (booking_page_mode !== undefined) updates.booking_page_mode = booking_page_mode
  if (couleurs_site !== undefined) updates.couleurs_site = couleurs_site === null ? null : lireCouleursSite(couleurs_site)
  if (couleurs_site_actives !== undefined) updates.couleurs_site_actives = couleurs_site_actives

  // Widgets affichés sur l'accueil. Les clés inconnues sont silencieusement
  // écartées (voir widgetsValides) plutôt que de faire échouer tout
  // l'enregistrement pour une checkbox mal nommée.
  if (dashboard_widgets !== undefined) {
    updates.dashboard_widgets = dashboard_widgets === null ? null : widgetsValides(dashboard_widgets)
  }

  // Slug personnalisé : format strict + unicité
  if (slug !== undefined) {
    const s = String(slug).trim().toLowerCase()
    if (!slugValide(s)) {
      return NextResponse.json({ error: 'Lien invalide : 3 à 40 caractères, lettres minuscules, chiffres et tirets uniquement (sans tiret au début/fin).' }, { status: 400 })
    }
    // Unicité du lien.
    //
    // La lecture passe par le client admin, et non par la session du laveur.
    // Depuis la fermeture de la lecture publique de `washers` (audit du
    // 2026-09-05), un laveur connecté ne voit plus que sa propre fiche : la
    // question « quelqu'un d'autre a-t-il déjà ce lien ? » ne pouvait donc
    // plus rien trouver, et ce contrôle ne servait plus à rien.
    //
    // Les données, elles, n'ont jamais été en danger : la colonne est
    // `slug text UNIQUE` en base, deux laveurs ne peuvent pas se retrouver
    // avec le même lien. Mais celui qui tombait sur un lien déjà pris
    // recevait une erreur 500 opaque au lieu d'une phrase claire.
    const disponibilite = await slugLibre(createAdminClient(), s, user.id)

    if (!disponibilite.ok) {
      // Une lecture en échec renverrait « personne », donc « lien libre ». La
      // contrainte de base rattraperait le doublon, mais avec un message que
      // personne ne comprend : on préfère demander de réessayer.
      logger.error('washer.slug.unicite_illisible', { userId: user.id }, disponibilite.erreur)
      return NextResponse.json(
        { error: 'Impossible de vérifier la disponibilité de ce lien. Réessayez dans un instant.' },
        { status: 503 },
      )
    }
    if (!disponibilite.libre) {
      return NextResponse.json({ error: 'Ce lien est déjà utilisé. Choisissez-en un autre.' }, { status: 409 })
    }
    updates.slug = s
  }

  if (name !== undefined) updates.name = String(name).trim()
  if (logo_url !== undefined) {
    // Seulement le retrait du logo, ou l'adresse que `api/washer/logo` a écrite pour CE compte.
    // Une adresse libre désignait le fichier d'un autre laveur, effacé à la purge du compte, ou
    // une adresse quelconque relue par le serveur (audit Claude Security, 2026-11-30, F20).
    const adresse = String(logo_url ?? '').trim()
    if (adresse && !logoDuCompte(adresse, user.id, process.env.NEXT_PUBLIC_SUPABASE_URL)) {
      return NextResponse.json({ error: 'Envoyez votre logo depuis le bouton prévu : une adresse d’image n’est pas acceptée.' }, { status: 400 })
    }
    updates.logo_url = adresse || null
  }
  if (welcome_message !== undefined) updates.welcome_message = welcome_message?.trim() || null
  if (brand_color !== undefined) updates.brand_color = brand_color || null
  if (team_size !== undefined) updates.team_size = Math.min(50, Math.max(1, Math.floor(Number(team_size)) || 1))
  if (smart_slot_enabled !== undefined) updates.smart_slot_enabled = Boolean(smart_slot_enabled)
  if (smart_slot_radius_minutes !== undefined) updates.smart_slot_radius_minutes = Math.min(60, Math.max(5, Number(smart_slot_radius_minutes)))
  if (smart_slot_discount_type !== undefined) updates.smart_slot_discount_type = smart_slot_discount_type
  if (smart_slot_discount_value !== undefined) updates.smart_slot_discount_value = Math.max(0, Number(smart_slot_discount_value))
  if (reservation_jour_meme !== undefined) updates.reservation_jour_meme = Boolean(reservation_jour_meme)
  if (silhouettes_vehicules !== undefined) updates.silhouettes_vehicules = Boolean(silhouettes_vehicules)
  if (silhouettes_couleur !== undefined) updates.silhouettes_couleur = Boolean(silhouettes_couleur)
  if (plusieurs_prestations !== undefined) updates.plusieurs_prestations = Boolean(plusieurs_prestations)
  if (recherche_voiture !== undefined) updates.recherche_voiture = Boolean(recherche_voiture)
  if (demander_type_vehicule !== undefined) updates.demander_type_vehicule = Boolean(demander_type_vehicule)
  // À prévoir sur place (prise, eau) : montré au client avant la réservation.
  if (besoin_prise !== undefined) updates.besoin_prise = Boolean(besoin_prise)
  if (besoin_eau !== undefined) updates.besoin_eau = Boolean(besoin_eau)
  // Onglet « Demander un devis » de la page publique ; sans effet tant que la fonction n'est pas ouverte au laveur (lib/demandesDevis.ts).
  if (demandes_devis !== undefined) updates.demandes_devis = Boolean(demandes_devis)
  if (travel_fee_tiers !== undefined) {
    // Ne conserver que les paliers cohérents (seuil > 0, frais >= 0), réduits à leurs deux champs.
    type Palier = { max_minutes?: unknown; max_km?: unknown; fee?: unknown }
    updates.travel_fee_tiers = Array.isArray(travel_fee_tiers)
      ? (travel_fee_tiers as Palier[])
          .filter(t => Number(t?.max_km ?? t?.max_minutes) > 0 && Number.isFinite(Number(t?.fee)) && Number(t?.fee) >= 0)
          .map(t => t.max_km != null
            ? { max_km: Number(t.max_km), fee: Number(t.fee) }
            : { max_minutes: Number(t.max_minutes), fee: Number(t.fee) })
      : []
  }
  if (base_address !== undefined) updates.base_address = base_address?.trim() || null
  if (travel_fee_mode !== undefined) updates.travel_fee_mode = travel_fee_mode
  if (background_theme !== undefined) updates.background_theme = background_theme || null
  if (website_url !== undefined) updates.website_url = website_url?.trim() || null
  if (meta_pixel_id !== undefined) updates.meta_pixel_id = pixelNettoye
  if (google_place_id !== undefined) updates.google_place_id = placeIdNettoye
  if (review_enabled !== undefined) updates.review_enabled = Boolean(review_enabled)
  if (review_delay_hours !== undefined) updates.review_delay_hours = Math.min(168, Math.max(0, Math.floor(Number(review_delay_hours)) || 0))
  if (google_review_url !== undefined) updates.google_review_url = google_review_url?.trim() || null
  // Fiche choisie dans « Ma note Google » : le lien des demandes d'avis suit, sauf si le laveur a collé le sien.
  else if (placeIdNettoye && placeIdNettoye !== profil.google_place_id
    && (!profil.google_review_url || ficheDuLien(profil.google_review_url) !== null)) {
    updates.google_review_url = lienAvisDeFiche(placeIdNettoye)
  }
  if (review_channel !== undefined && ['email', 'sms', 'both'].includes(review_channel)) updates.review_channel = review_channel
  // Expéditeur SMS : refusé plutôt que tronqué.
  //
  // La règle vient des opérateurs français, pas de nous : 11 caractères,
  // lettres et chiffres uniquement. Tout le reste est remplacé à l'arrivée par
  // l'expéditeur du compte d'envoi, sans prévenir personne.
  //
  // Le champ acceptait jusqu'ici 20 caractères et le code tronquait à 11 au
  // moment de l'envoi. Le 2026-09-27, « AutoNettoyage » (13) est ainsi parti en
  // « AutoNettoya » — un nom coupé, approuvé nulle part, donc remplacé. Le
  // laveur voyait son nom correctement enregistré dans ses réglages et recevait
  // ses SMS sous un autre nom, sans aucune explication.
  if (sms_sender !== undefined) {
    const expediteur = String(sms_sender ?? '').trim()
    if (expediteur && !/^[A-Za-z0-9]{1,11}$/.test(expediteur)) {
      return NextResponse.json(
        {
          error: expediteur.length > 11
            ? `« ${expediteur} » fait ${expediteur.length} caractères : les opérateurs en acceptent 11 au maximum. Essayez une version plus courte.`
            : 'L\'expéditeur ne peut contenir que des lettres et des chiffres — ni espace, ni tiret, ni accent, ni apostrophe.',
        },
        { status: 400 },
      )
    }
    // Un nom déjà approuvé pour un AUTRE laveur est refusé : sans ça, n'importe quel compte
    // envoyait des SMS sous le nom d'un concurrent (audit Claude Security, 2026-11-30, F15).
    if (expediteur && expediteur !== profil.sms_sender) {
      const { data: pris, error: errPris } = await createAdminClient()
        .from('washers').select('id').ilike('sms_sender', expediteur).eq('sms_sender_statut', 'approuve').neq('user_id', user.id).limit(1)
      if (errPris) return errorResponse('washer.patch.sms_sender_check', errPris)
      if ((pris ?? []).length > 0) {
        return NextResponse.json({ error: `« ${expediteur} » est déjà le nom d'expéditeur d'un autre compte. Choisissez-en un autre.` }, { status: 409 })
      }
    }
    updates.sms_sender = expediteur || null
    // Un nom nouveau ou modifié repart en attente d'approbation par l'équipe, même s'il figure
    // dans la liste des noms connus chez Brevo : cette liste ne dit pas à QUI le nom appartient
    // (F15). Tant que l'approbation n'est pas donnée, les SMS partent avec WashBoard.
    if (!expediteur) updates.sms_sender_statut = 'aucun'
    else if (expediteur !== profil.sms_sender) updates.sms_sender_statut = 'en_attente'
  }
  if (followup_enabled !== undefined) updates.followup_enabled = Boolean(followup_enabled)
  if (followup_delay_days !== undefined) updates.followup_delay_days = Math.min(730, Math.max(1, Math.floor(Number(followup_delay_days)) || 90))
  if (followup_message !== undefined) updates.followup_message = followup_message?.trim().slice(0, 500) || null
  // Rappels de rendez-vous par email (lib/rappelsRdv.ts) : libres pour tous les plans, un email ne coûte rien.
  if (rappel_rdv_actif !== undefined) updates.rappel_rdv_actif = Boolean(rappel_rdv_actif)
  if (rappel_rdv_heures !== undefined) {
    const heures = normaliserHeures(rappel_rdv_heures)
    // Allumés sans aucun délai, rien ne partirait : refusé plutôt que silencieusement inutile.
    if (!Array.isArray(rappel_rdv_heures) || heures.length === 0) {
      return NextResponse.json({ error: `Choisissez au moins un délai, entre 1 et ${RAPPEL_HEURES_MAX} heures avant le rendez-vous.` }, { status: 400 })
    }
    updates.rappel_rdv_heures = heures
  }

  // ── Informations de facturation (portées sur les factures aux clients) ──
  // Numéro de la prochaine facture : permet à un laveur qui facturait déjà
  // ailleurs de CONTINUER sa suite (la loi veut une numérotation continue).
  // Jamais en arrière : un numéro déjà utilisé produirait un doublon, que la
  // base refuserait au moment d'émettre — la facture ne sortirait pas.
  if (facture_prochain_numero !== undefined) {
    const suivant = Number(facture_prochain_numero)
    const actuel = Number(profil.facture_prochain_numero ?? 1)
    if (!Number.isInteger(suivant) || suivant < 1 || suivant > 999_999) {
      return NextResponse.json({ error: 'Numéro de facture invalide (entre 1 et 999 999).' }, { status: 400 })
    }
    if (suivant < actuel) {
      return NextResponse.json(
        { error: `Le numéro ne peut pas revenir en arrière : la prochaine facture est déjà la n° ${actuel}.` },
        { status: 400 },
      )
    }
    updates.facture_prochain_numero = suivant
  }
  if (facture_statut !== undefined) {
    if (!['ei', 'societe'].includes(facture_statut)) {
      return NextResponse.json({ error: 'Statut juridique invalide.' }, { status: 400 })
    }
    updates.facture_statut = facture_statut
  }
  if (facture_forme_juridique !== undefined) updates.facture_forme_juridique = String(facture_forme_juridique ?? '').trim().slice(0, 60) || null
  if (facture_capital !== undefined) updates.facture_capital = String(facture_capital ?? '').trim().slice(0, 40) || null
  if (facture_immatriculation !== undefined) updates.facture_immatriculation = String(facture_immatriculation ?? '').trim().slice(0, 80) || null
  if (facture_nom_legal !== undefined) updates.facture_nom_legal = String(facture_nom_legal ?? '').trim().slice(0, 120) || null
  if (facture_adresse !== undefined) updates.facture_adresse = String(facture_adresse ?? '').trim().slice(0, 300) || null
  if (facture_siret !== undefined) {
    const siret = normaliserSiret(String(facture_siret ?? ''))
    if (siret && !siretValide(siret)) {
      return NextResponse.json(
        { error: 'Numéro invalide : SIRET (14 chiffres, avis de situation Insee), numéro BCE belge (10 chiffres) ou numéro IDE suisse (CHE-123.456.789).' },
        { status: 400 },
      )
    }
    // Pays du téléphone confirmé (choisi à l'inscription) : belge ou suisse, l'identifiant doit avoir
    // le format de ce pays. Un numéro français ne contraint rien (il peut facturer avec un BCE).
    const paysLaveur = paysDuTelephoneLaveur((profil as { phone?: string | null }).phone)
    if (siret && paysLaveur && !identifiantValidePour(paysLaveur, siret)) {
      return NextResponse.json({ error: reglesPays(paysLaveur).identifiantErreur }, { status: 400 })
    }
    updates.facture_siret = siret || null
  }
  if (facture_regime_tva !== undefined) {
    if (!['franchise', 'assujetti'].includes(facture_regime_tva)) {
      return NextResponse.json({ error: 'Régime de TVA invalide.' }, { status: 400 })
    }
    updates.facture_regime_tva = facture_regime_tva
  }
  if (facture_taux_tva !== undefined) {
    const taux = Number(facture_taux_tva)
    if (!(TAUX_TVA as readonly number[]).includes(taux)) {
      return NextResponse.json({ error: 'Taux de TVA invalide.' }, { status: 400 })
    }
    updates.facture_taux_tva = taux
  }
  if (facture_numero_tva !== undefined) {
    const numero = normaliserNumeroTva(String(facture_numero_tva ?? ''))
    if (numero && !numeroTvaValide(numero)) {
      return NextResponse.json(
        // Le message du pays du téléphone confirmé (belge, suisse, luxembourgeois, québécois), sinon français.
        { error: reglesPays(paysDuTelephoneLaveur((profil as { phone?: string | null }).phone) ?? 'FR').numeroTvaErreur },
        { status: 400 },
      )
    }
    updates.facture_numero_tva = numero || null
  }

  if (zone_config !== undefined) {
    let config = zone_config as ZoneConfig
    // Pour le mode vol d'oiseau, géocoder l'adresse de base une seule fois à la sauvegarde
    if (config?.enabled && config.type === 'crow' && config.center_address) {
      const apiKey = getMapsApiKey()
      if (apiKey) {
        try {
          const url  = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(config.center_address)}&key=${apiKey}`
          const data = await (await fetch(url)).json()
          const loc  = data.results?.[0]?.geometry?.location
          if (loc) config = { ...config, center_lat: loc.lat, center_lng: loc.lng }
        } catch (e) {
          // Facultatif : sans coordonnees la zone retombe sur le geocodage a la
          // volee. On trace quand meme, une panne Google se voyait autrement nulle part.
          logger.error('washer.zone.geocode_failed', {}, e)
        }
      }
    }
    updates.zone_config = config
  }

  // Horodate l'action DU LAVEUR. `updated_at` ne peut pas jouer ce rôle : la
  // base le réécrit à chaque UPDATE de la ligne, donc aussi quand le cron pose
  // `trial_reminder_sent_at` ou quand le webhook Stripe change l'abonnement.
  // Résultat, une fiche « modifiée hier » pouvait ne rien devoir au laveur —
  // c'est ce qui a rendu la colonne inexploitable pour le suivi client.
  // Posé seulement s'il y a quelque chose à écrire : un formulaire renvoyé sans
  // le moindre champ valide n'est pas une modification.
  if (Object.keys(updates).length > 0) {
    updates.profile_updated_at = new Date().toISOString()
  }

  const { data: avantPixel } = meta_pixel_id !== undefined
    ? await supabase.from('washers').select('id, meta_pixel_id').eq('user_id', user.id).maybeSingle()
    : { data: null }

  const { error } = await supabase
    .from('washers')
    .update(updates)
    .eq('user_id', user.id)

  if (error) {
    // Deux laveurs qui réclament le même lien au même instant passent tous les
    // deux le contrôle ci-dessus ; c'est la contrainte d'unicité de la base qui
    // tranche. Le perdant mérite la même phrase claire que les autres, pas une
    // erreur interne.
    if (error.code === '23505') {
      return NextResponse.json({ error: 'Ce lien est déjà utilisé. Choisissez-en un autre.' }, { status: 409 })
    }
    // Colonnes `besoin_prise` / `besoin_eau` pas encore créées (SQL pas passé) : rien n'est cassé, l'option n'est pas en service.
    if (migrationEnAttente(error)) {
      return NextResponse.json({ error: 'Cette option n’est pas encore activée sur WashBoard. Réessayez plus tard.' }, { status: 503 })
    }
    return errorResponse('washer.patch.db', error)
  }
  // La clé de l'API Conversions est liée à un pixel : elle part avec lui.
  if (avantPixel && avantPixel.meta_pixel_id !== pixelNettoye) {
    const { error: errCle } = await createAdminClient().from(TABLE_CLES).delete().eq('washer_id', avantPixel.id)
    if (errCle && !migrationEnAttente(errCle)) logger.error('washer.patch.meta_conversions.delete_failed', { washerId: avantPixel.id }, errCle)
  }
  if (updates.sms_sender_statut === 'en_attente') {
    await notifierEquipe({
      title: 'Expéditeur SMS à approuver',
      body: `🏢 ${profil.name}\n📱 Nom demandé : ${updates.sms_sender}\nÀ valider dans Équipe › Expéditeurs SMS, après l'approbation Brevo.`,
      url: '/dashboard/support/expediteurs',
    })
  }
  return NextResponse.json({ success: true })
}
