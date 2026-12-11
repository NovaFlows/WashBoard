export type ZoneConfig =
  | { enabled: true; type: 'road';        center_address: string; radius_km: number }
  | { enabled: true; type: 'crow';        center_address: string; radius_km: number; center_lat?: number; center_lng?: number }
  | { enabled: true; type: 'departments'; departments: string[] }
  | { enabled: false }
  | null

export type Washer = {
  booking_page_mode?: 'default' | 'custom'
  id: string
  user_id: string | null
  name: string
  slug: string
  phone: string | null
  logo_url: string | null
  welcome_message: string | null
  brand_color: string | null
  zone_config: ZoneConfig
  google_refresh_token: string | null
  team_size: number
  smart_slot_enabled: boolean
  smart_slot_radius_minutes: number
  smart_slot_discount_type: 'fixed' | 'percent'
  smart_slot_discount_value: number
  reservation_jour_meme: boolean
  /** Le véhicule choisi apparaît en 3D sur la page de réservation (interrupteur de l'écran
   *  Prestations, allumé par défaut pour tous, 2026-10-19). Seul `false` l'éteint : `undefined`
   *  tant que la colonne n'existe pas en base, `null` — les deux valent « affiché ». */
  silhouettes_vehicules?: boolean | null
  /** Le véhicule choisi apparaît dans ses vraies couleurs (public/silhouettes/couleur/) ; sinon grisé (2026-11-13, défaut : grisé). Absent avant le SQL. */
  silhouettes_couleur?: boolean | null
  /** Le client peut cumuler plusieurs prestations dans une réservation (lib/plusieursPrestations.ts). Éteint par défaut ; absent avant le SQL. */
  plusieurs_prestations?: boolean | null
  /** Page de réservation : « Trouvez votre voiture » (marque puis modèle) choisit le type de véhicule (lib/voitures.ts). Éteint par défaut ; absent avant le SQL. */
  recherche_voiture?: boolean | null
  /** Le client choisit le type de véhicule (citadine, SUV…). `false` : un seul prix par
   *  prestation, voir `prestationsSelonLeType` (lib/prestation.ts). */
  demander_type_vehicule?: boolean | null
  /** À prévoir sur place : accès à une prise électrique / à un point d'eau (le camion n'a ni générateur ni cuve). Absent avant le SQL = faux. */
  besoin_prise?: boolean | null
  besoin_eau?: boolean | null
  travel_fee_tiers: { max_minutes?: number; max_km?: number; fee: number }[]
  base_address: string | null
  travel_fee_mode: 'base' | 'previous'
  background_theme: string | null
  website_url: string | null
  /** Pixel Meta du laveur. `null` = aucun, donc aucun bandeau de consentement
   *  et aucun script tiers sur sa page de réservation. */
  meta_pixel_id?: string | null
  /** Identifiant de fiche Google (`lib/googleReviews.ts`, `reviewsForWasher`).
   *  `null`/absent : la note affichée vient uniquement de ce que le site du
   *  laveur publie lui-même, s'il en publie une. Optionnel : absent tant que
   *  la colonne n'existe pas encore en base (voir le reste du fichier). */
  google_place_id?: string | null
  account_status: 'active' | 'deactivated' | 'pending_deletion'
  deletion_scheduled_at: string | null
  plan: 'decouverte' | 'starter' | 'pro' | 'business'
  grandfathered: boolean
  review_enabled: boolean
  review_delay_hours: number
  google_review_url: string | null
  review_channel: 'email' | 'sms'
  sms_sender: string | null
  sms_sender_statut?: string | null
  followup_enabled: boolean
  followup_delay_days: number
  followup_message: string | null
  /** Rappels de rendez-vous par email (lib/rappelsRdv.ts). Absents tant que la colonne n'existe pas : valent « allumé, 24 h et 3 h avant ». */
  rappel_rdv_actif?: boolean | null
  rappel_rdv_heures?: number[] | null
  created_at: string
  // Preuve d'acceptation des CGV à l'inscription (voir api/auth/signup).
  // `null` pour tout compte créé avant ce contrôle.
  cgv_acceptees_le: string | null
  cgv_acceptees_ip: string | null
  // Widgets affichés sur l'accueil (voir lib/dashboardWidgets.ts). `undefined`
  // tant que la colonne n'existe pas en base, `null` tant que le laveur n'a
  // jamais ouvert le réglage — les deux valent « tout afficher ».
  dashboard_widgets?: string[] | null
  // Facturation aux clients (voir lib/facture.ts). Optionnels : absents tant
  // que les colonnes n'existent pas en base.
  facture_statut?: 'ei' | 'societe'
  facture_nom_legal?: string | null
  facture_siret?: string | null
  facture_adresse?: string | null
  facture_forme_juridique?: string | null
  facture_capital?: string | null
  facture_immatriculation?: string | null
  facture_regime_tva?: 'franchise' | 'assujetti'
  facture_taux_tva?: number
  facture_numero_tva?: string | null
  facture_prochain_numero?: number
  /** Dernière fois que le laveur a ouvert son tableau de bord (`SuiviConnexion`, au plus une
   *  fois par demi-heure), pour l'équipe. `null` : jamais depuis le 2026-10-21. */
  derniere_connexion_le?: string | null
}

export type ServiceAddon = {
  id: string
  label: string
  price: number
  category: string
  duration_minutes?: number
  /** Une phrase sous l'option, lue par le client avant de la cocher. */
  description?: string
}

export type CategoryType = {
  id: string
  name: string
}

export type ServiceCategory = {
  id: string
  washer_id: string
  name: string
  types: CategoryType[]
  display_order: number
}

export type Service = {
  id: string
  washer_id: string
  category_id: string | null
  name: string
  description: string | null
  price: number
  duration_minutes: number
  vehicle_types: string[]
  vehicle_price_overrides: Record<string, number>
  addons: ServiceAddon[]
  /** En veille : conservee en base, invisible pour les clients. */
  en_veille?: boolean
  /** Prévient le client que le lavage exige un lieu adapté (absent tant que la colonne n'est pas posée en base). */
  lieu_adapte?: boolean
  /** Prestation faite seulement à domicile ou seulement au centre auto ; vide = les deux (absent avant le SQL). */
  lieu_restreint?: 'domicile' | 'centre' | null
  /** Heures de début proposées (« HH:MM ») ; vide = toutes celles des horaires (absent avant le SQL). */
  heures_debut?: string[] | null
  /** Identifiants des centres où la prestation se fait ; vide = tous (absent avant le SQL). */
  centres_ids?: string[] | null
}

export type Availability = {
  id: string
  washer_id: string
  day_of_week: number
  start_time: string
  end_time: string
}

export type Booking = {
  id: string
  washer_id: string
  service_id: string
  client_name: string
  client_email: string
  client_phone: string
  address: string
  /** 'centre' : au centre auto du laveur (lib/centreAuto.ts) ; absent avant la migration. */
  lieu?: 'domicile' | 'centre' | null
  lat: number | null
  lng: number | null
  scheduled_at: string
  status: 'pending' | 'confirmed' | 'cancelled' | 'done'
  notes: string | null
  google_calendar_event_id: string | null
  is_smart_slot: boolean
  smart_discount: number
  closed_late: boolean
  booked_price: number | null
  /** Remise accordée par le laveur, déjà retranchée de `booked_price` (lib/remiseLaveur.ts). */
  remise_laveur?: number | null
  /** Rendez-vous saisi par le laveur dans son agenda (pas de mail au client pour une remise). */
  saisie_par_laveur?: boolean | null
  vehicle_count: number
  is_professional: boolean
  company_name: string | null
  siret: string | null
  billing_address: string | null
  vehicles_detail: VehicleItem[] | null
  created_at: string
  facture_numero?: string | null
  facture_emise_le?: string | null
  /** Acompte demandé au client (lib/acompte.ts) ; absent si le laveur n'en demande pas. */
  acompte_montant?: number | null
  acompte_statut?: 'en_attente' | 'recu' | null
  acompte_echeance?: string | null
  /** Rappel de paiement envoyé au client (api/cron/acomptes), une seule fois. */
  acompte_rappel_le?: string | null
}

export type Unavailability = {
  id: string
  washer_id: string
  start_date: string
  end_date: string
  label: string | null
  team_members_off: number
  /** Plage horaire bloquée (heure de Paris) ; null = toute la journée. Absentes avant la migration. */
  start_time?: string | null
  end_time?: string | null
  created_at: string
}

export type VehicleItem = {
  type: string
  count: number
  unit_price: number
  label?: string
  models?: string[]
  /** Options choisies pour CE véhicule précis.
   *
   *  Absent sur les réservations enregistrées avant le 20/09/2026 : leurs
   *  options étaient communes à toute la commande (`selected_addons`). Les
   *  deux formes cohabitent, `lib/pricing` les distingue — voir `dureeTotale`
   *  et `prixOptions`. */
  addons?: ServiceAddon[]
}

export type BookingFormData = {
  service_id: string
  vehicle_type: string
  vehicle_count: number
  booked_price: number
  is_professional: boolean
  company_name?: string
  siret?: string
  billing_address?: string
  vehicles_detail?: VehicleItem[]
  selected_addons?: ServiceAddon[]
  travel_fee?: number
  travel_fee_tiers?: { max_minutes?: number; max_km?: number; fee: number }[]
  address: string
  /** À domicile (par défaut) ou au centre auto du laveur (lib/centreAuto.ts). */
  lieu?: 'domicile' | 'centre'
  scheduled_at: string
  client_name: string
  client_email: string
  client_phone: string
  notes?: string
  is_smart_slot?: boolean
  smart_discount?: number
}
