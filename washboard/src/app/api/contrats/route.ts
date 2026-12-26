import { NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { withErrorHandling } from '@/lib/apiError'
import { migrationEnAttente } from '@/lib/migrationEnAttente'
import { laveurDesContrats } from '@/lib/contratsRoute'
import { lienContrat } from '@/lib/bookingToken'
import { ligneRendezVous } from '@/lib/demandesDevis'
import { normalizePhone } from '@/lib/phone'
import { SITE_URL_FALLBACK } from '@/lib/plan'
import { fuseauDuLaveur } from '@/lib/fuseaux'
import { saisieDe } from '@/lib/dateUtils'
import { composerPapier, detailLignes, estGenre, finDuContrat, lireModele, lireSaisie, manqueAuModele, resumeLignes, totalLignes } from '@/lib/contrats'
import { dateEnLettres, lireModeles, listerContrats, poserPassages, vendeurDe, type Contrat } from '@/lib/contratsServeur'
import { envoyerASigner } from '@/lib/contratsEnvois'

const PAS_PRET = 'Les contrats seront disponibles dans un instant. Réessayez un peu plus tard.'

/** L'écran « Contrats » : modèles et contrats du laveur connecté. */
export const GET = withErrorHandling('contrats.get', async () => {
  const acces = await laveurDesContrats()
  if (!acces.ok) return acces.response
  const { admin, laveur } = acces
  const [modeles, contrats] = await Promise.all([lireModeles(admin, laveur.id), listerContrats(admin, laveur.id)])
  return NextResponse.json({ modeles, contrats, vendeur: vendeurDe(laveur) })
})

/** Enregistre un modèle. Il n'est proposé aux clients que s'il est complet et signé. */
export const PUT = withErrorHandling('contrats.modele', async (req: Request) => {
  const acces = await laveurDesContrats()
  if (!acces.ok) return acces.response
  const corps = await req.json().catch(() => null) as { genre?: unknown; modele?: unknown; propose?: unknown } | null
  if (!estGenre(corps?.genre)) return NextResponse.json({ error: 'Modèle inconnu.' }, { status: 400 })
  const contenu = lireModele(corps.genre, corps.modele)
  const propose = corps.genre === 'particulier' && corps.propose === true
  const manque = propose ? manqueAuModele(corps.genre, contenu) : null
  if (manque) return NextResponse.json({ error: manque }, { status: 400 })
  const { error } = await acces.admin.from('modeles_contrat')
    .upsert({ washer_id: acces.laveur.id, genre: corps.genre, contenu, propose, updated_at: new Date().toISOString() }, { onConflict: 'washer_id,genre' })
  if (error) {
    if (migrationEnAttente(error)) return NextResponse.json({ error: PAS_PRET }, { status: 503 })
    throw error
  }
  return NextResponse.json({ ok: true, modele: contenu, propose })
})

/** Contrat écrit par le laveur pour une entreprise. `envoyer` : part par e-mail ; sinon le laveur partage le lien (WhatsApp). */
export const POST = withErrorHandling('contrats.post', async (req: Request) => {
  const acces = await laveurDesContrats()
  if (!acces.ok) return acces.response
  const { admin, laveur } = acces
  const corps = await req.json().catch(() => null) as { envoyer?: unknown; existant?: unknown } | null
  // Déjà signé ailleurs : ni modèle, ni signature, ni e-mail. Les lavages se posent tout de suite.
  const existant = corps?.existant === true
  const lu = lireSaisie(corps, new Date(), existant)
  if (!lu.ok) return NextResponse.json({ error: lu.erreur }, { status: 400 })
  const { saisie } = lu
  const envoyer = !existant && corps?.envoyer === true
  if (envoyer && !saisie.email) return NextResponse.json({ error: 'Indiquez l’e-mail du client.' }, { status: 400 })
  const telephone = saisie.telephone ? normalizePhone(saisie.telephone) : ''
  if (saisie.telephone && !telephone) return NextResponse.json({ error: 'Ce numéro de téléphone n’est pas valide.' }, { status: 400 })

  const { modele } = (await lireModeles(admin, laveur.id)).entreprise
  const manque = existant ? null : manqueAuModele('entreprise', modele)
  if (manque) return NextResponse.json({ error: manque, modele: true }, { status: 400 })

  const id = randomUUID()
  const fuseau = fuseauDuLaveur(laveur)
  const premier = saisieDe(new Date(saisie.premierLe), fuseau).date
  const fin = existant ? saisie.finLe ?? null : saisie.mois ? finDuContrat(premier, saisie.mois) : null
  const forfait = saisie.forfait !== null
  const prix = saisie.forfait ?? totalLignes(saisie.lignes)
  const prestation = resumeLignes(saisie.lignes)
  const ligne = {
    id, washer_id: laveur.id, genre: 'entreprise', statut: existant ? 'actif' : 'envoye', nom: saisie.nom, entreprise: saisie.entreprise || null,
    email: saisie.email, telephone, adresse: saisie.adresse, prestation, rythme: saisie.rythme, prix, forfait,
    duree_minutes: saisie.dureeMinutes, premier_le: saisie.premierLe, fin_le: fin, a_placer: [],
    rendez_vous: {
      service_id: null, vehicle_count: 1, vehicles_detail: null, selected_addons: [ligneRendezVous(id, prestation, prix, saisie.dureeMinutes)],
      travel_fee: 0, remise_laveur: 0, company_name: saisie.entreprise || null, siret: saisie.siret || null, billing_address: null, is_professional: !!saisie.entreprise,
    },
    papier: { ...composerPapier(modele, {
      genre: 'entreprise', prestation: detailLignes(saisie.lignes, forfait), adresse: saisie.adresse, rythme: saisie.rythme, prix, forfait,
      premier: dateEnLettres(premier), fin: fin && dateEnLettres(fin),
    }, vendeurDe(laveur), { nom: saisie.nom, entreprise: saisie.entreprise || null, siret: saisie.siret || null, adresse: saisie.adresse }), ...(existant ? { importe: true, signatureLaveur: null } : {}) },
  }
  const { data, error } = await admin.from('contrats').insert(ligne).select('*').single()
  if (error) {
    if (migrationEnAttente(error)) return NextResponse.json({ error: PAS_PRET }, { status: 503 })
    throw error
  }
  if (existant) {
    const { poses, aPlacer } = await poserPassages(admin, { ...data, prix: Number(data.prix), a_placer: data.a_placer ?? [] } as Contrat, laveur, fuseau)
    return NextResponse.json({ id, poses: poses.length, aPlacer }, { status: 201 })
  }
  const parti = envoyer ? await envoyerASigner(admin, data as Contrat, laveur) : false
  return NextResponse.json({ id, lien: lienContrat(id, SITE_URL_FALLBACK), envoye: parti }, { status: 201 })
})
