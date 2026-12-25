'use client'

import { useEffect, useState } from 'react'
import ContratsV2 from '@/components/dashboard/contrats/ContratsV2'
import ContratClient from '@/components/contrats/ContratClient'
import EncartAbonnement from '@/components/contrats/EncartAbonnement'
import SignerAbonnement from '@/components/contrats/SignerAbonnement'
import PageClientLaveur from '@/components/contrats/PageClientLaveur'
import { composerPapier, dureesProposees, finDuContrat, lireModele, passages, type ContratListe, type GenreContrat } from '@/lib/contrats'

// Banc d'essai des contrats : les écrans, sans base. Les appels aux API échouent, sauf interception par le test navigateur.

const ID = '00000000-0000-4000-8000-000000000001'
const TRACE = 'M20 80L40 30L55 70L70 25L90 85L120 50L160 60L210 40L280 70'
const vendeur = { nom: 'Éclat Mobile', adresse: '8 rue des Ateliers, 75000 Paris', siret: '000 000 000 00000', telephone: '06 39 98 12 34', logoUrl: null, couleur: '#7c3aed', nomLegal: 'Sam Petit EI', tva: 'TVA non applicable, art. 293 B du CGI.', retard: 'En cas de retard de paiement : pénalités au taux de trois fois le taux d’intérêt légal, et indemnité forfaitaire de 40 € pour frais de recouvrement (art. L441-10 du Code de commerce).' }
const laveur = { name: 'Éclat Mobile', phone: '+33639981234', plan: 'pro' as const, brand_color: '#7c3aed', grandfathered: true }
const adresse = '12 rue des Lilas, 75000 Paris'
const modele = (g: GenreContrat, signature: string | null) => lireModele(g, { ...lireModele(g, null), signature })
const papier = (g: GenreContrat, pro = g === 'entreprise') => composerPapier(modele(g, TRACE), {
  genre: g, prestation: g === 'particulier' ? 'Lavage complet' : '3 × Lavage extérieur à 35 € l’unité', adresse, rythme: 'mois', prix: g === 'particulier' ? 76 : 105, prixPlein: g === 'particulier' ? 80 : null,
  forfait: false, premier: 'samedi 23 janvier 2027', fin: null,
}, vendeur, { nom: 'Camille Durand', entreprise: pro ? 'Garage du Parc' : null, adresse })

export default function ContratsDemo({ etape }: { etape: string }) {
  const [maintenant, setMaintenant] = useState<number | null>(null)
  // eslint-disable-next-line react-hooks/set-state-in-effect -- dates calculées au navigateur seulement, pour un rendu serveur stable
  useEffect(() => setMaintenant(Date.now()), [])
  if (!maintenant) return null
  const premier = new Date(maintenant + 3 * 86_400_000)
  premier.setHours(10, 0, 0, 0)
  const iso = premier.toISOString()
  const dates = passages(iso, 'mois', { max: 4 }).slice(1).map(p => p.debut)

  const durees = dureesProposees('mois').map(mois => ({ mois, fin: mois === null ? null : finDuContrat(dates[0].slice(0, 10), mois), articles: papier('particulier').articles, articlesPro: papier('particulier', true).articles }))

  if (etape === 'liste' || etape === 'vide') {
    const c = (id: string, champs: Partial<ContratListe>): ContratListe => ({
      id, genre: 'particulier', statut: 'actif', nom: 'Camille Durand', entreprise: null, email: 'camille@exemple.fr', telephone: '+33639981234', prestation: 'Lavage complet', rythme: 'mois', prix: 76, forfait: false,
      premier_le: iso, fin_le: null, signe_le: iso, arrete_le: null, created_at: iso, a_placer: [], prochain: dates[0], lien: 'https://exemple.fr/contrat/1', ...champs,
    })
    const signature = etape === 'vide' ? null : TRACE
    return <div className="wb-dashboard-shell min-h-screen bg-[color:var(--v2-color-fond)] px-3 pt-6"><ContratsV2 fuseau="Europe/Paris" aujourdhui={iso.slice(0, 10)}
      prestations={[{ id: 'a', nom: 'Lavage extérieur', prix: 35, duree: 45 }, { id: 'b', nom: 'Lavage complet', prix: 80, duree: 120 }]}
      initial={{
        vendeur, modeles: { particulier: { modele: modele('particulier', signature), propose: !!signature }, entreprise: { modele: modele('entreprise', signature), propose: false } },
        contrats: etape === 'vide' ? [] : [
          c('1', { a_placer: [dates[1].slice(0, 10)] }), c('2', { nom: 'Alex Morel', entreprise: 'Garage du Parc', genre: 'entreprise', statut: 'envoye', prestation: '3 × Lavage extérieur', rythme: 'semaine', prix: 105, signe_le: null }),
          c('3', { nom: 'Sam Petit', prestation: 'Lavage extérieur', rythme: 'quinzaine', prix: 31.5 }), c('4', { nom: 'Lou Bernard', statut: 'arrete', arrete_le: iso }),
        ],
      }} /></div>
  }
  if (etape === 'encart') return <div className="mx-auto max-w-md bg-white p-4 text-center"><EncartAbonnement bookingId={ID} jeton={null} accent="#7c3aed" essai={{ rythme: 'mois', prix: 76, plein: 80, lien: '#' }} /></div>
  if (etape === 'abonnement') return <PageClientLaveur laveur={laveur} message="Votre abonnement"><SignerAbonnement id={ID} jeton="x" accent="#7c3aed" fuseau="Europe/Paris" nom="Camille Durand" prestation="Lavage complet" plein={80}
    offres={[{ rythme: 'quinzaine', prix: 72.25, dates, durees, papier: papier('particulier') }, { rythme: 'mois', prix: 76, dates, durees, papier: papier('particulier') }]} /></PageClientLaveur>
  const genre: GenreContrat = etape === 'signer' ? 'entreprise' : 'particulier'
  return <PageClientLaveur laveur={laveur} message={genre === 'particulier' ? 'Votre abonnement' : 'Votre contrat'}><ContratClient id={ID} jeton="x" accent="#7c3aed" statut={etape === 'signer' ? 'envoye' : etape === 'arrete' ? 'arrete' : 'actif'} fini={false} particulier={genre === 'particulier'}
    nom="Camille Durand" prestation="Lavage complet" rythme="mois" prix={76} forfait={false} adresse={adresse} dureeMinutes={120} papier={papier(genre)} signature={etape === 'signer' ? null : TRACE} signeNom={etape === 'signer' ? null : 'Camille Durand'} fin={null} arretEnLigne
    lavages={etape === 'gerer' ? [{ id: 'z', debut: iso, modifiable: false }, ...dates.map((d, i) => ({ id: String(i), debut: d, modifiable: true }))] : []} aVenir={dates}
    laveur={{ id: ID, name: 'Éclat Mobile', telephone: '06 39 98 12 34', reservationJourMeme: false, equipe: 1, fuseau: 'Europe/Paris' }}
    availabilities={Array.from({ length: 7 }, (_, i) => ({ id: String(i), washer_id: ID, day_of_week: i, start_time: '09:00', end_time: '18:00' }))} /></PageClientLaveur>
}
