import path from 'path'
import { existsSync } from 'fs'
import { Document, Page, Text, View, Image, Svg, Circle, StyleSheet, Font } from '@react-pdf/renderer'
import { VEHICLE_LABELS } from '@/lib/vehicle-labels'
import { adresseAvecLieu } from '@/lib/centreAuto'
import { libellePrestations } from '@/lib/detailRendezVous'
import { FUSEAU } from '@/lib/dateUtils'
import { lignesFacture } from '@/lib/facture'
import { montantPrevu } from '@/lib/cloture'
import { logger } from '@/lib/logger'
import type { Style } from '@react-pdf/types'
import type { ServiceAddon } from '@/types'
import { sansTraduction, type Traducteur } from '@/lib/i18n/traduire'

// Même famille visuelle que les e-mails (lib/email/gabarit.ts) : papier, carte blanche à filet
// fin, encre, Archivo, étiquettes en petites capitales, total sous un filet d'encre. Aucun bleu :
// le document est au nom du laveur.

const C = { papier: '#F6F5F3', carte: '#FFFFFF', encre: '#16161A', gris: '#6B6B76', filet: '#E8E8E9', ambre: '#9A5B00', rouge: '#B3261E' }

// Polices : si un fichier manque, repli sur Helvetica (jamais d'erreur 500 pour une police).
const DOSSIER_POLICES = () => path.join(process.cwd(), 'src/components/pdf/polices')
type Police = { reg: string; semi: string; bold: string; titre: string }
let police: Police | null = null

function chargerPolices(): Police {
  if (police) return police
  const f = (n: string) => path.join(DOSSIER_POLICES(), n)
  const fichiers = ['archivo-400.ttf', 'archivo-600.ttf', 'archivo-700.ttf', 'archivo-titre-700.ttf']
  try {
    if (fichiers.every(n => existsSync(f(n)))) {
      Font.register({
        family: 'Archivo',
        fonts: [
          { src: f('archivo-400.ttf'), fontWeight: 400 },
          { src: f('archivo-600.ttf'), fontWeight: 600 },
          { src: f('archivo-700.ttf'), fontWeight: 700 },
        ],
      })
      Font.register({ family: 'ArchivoTitre', src: f('archivo-titre-700.ttf'), fontWeight: 700 })
      Font.registerHyphenationCallback(m => [m])
      return (police = { reg: 'Archivo', semi: 'Archivo', bold: 'Archivo', titre: 'ArchivoTitre' })
    }
  } catch { /* repli ci-dessous */ }
  logger.warn('pdf.confirmation.polices_absentes', {})
  Font.registerHyphenationCallback(m => [m])
  return (police = { reg: 'Helvetica', semi: 'Helvetica-Bold', bold: 'Helvetica-Bold', titre: 'Helvetica-Bold' })
}

/** Style de police : Archivo se règle par graisse, Helvetica par nom de famille. */
const fp = (p: Police, g: 'reg' | 'semi' | 'bold' | 'titre') => {
  const poids = { reg: 400, semi: 600, bold: 700, titre: 700 }[g] as 400 | 600 | 700
  return p.reg === 'Archivo' ? { fontFamily: g === 'titre' ? p.titre : 'Archivo', fontWeight: poids } : { fontFamily: g === 'reg' ? p.reg : p.bold }
}

/** U+202F et ʻ sont absents de la police. */
const net = (s: string) => s.replace(/\u202f/g, '\u00a0').replace(/\u02bb/g, '\u2018')
/** Le code postal et la ville passent à la ligne plutôt que d'être coupés au milieu. */
const enLignes = (adresse: string) => adresse.replace(/,\s+(?=\d{4,5}\s+\D)/, '\n')
const maj = (s: string, loc: string) => s.charAt(0).toLocaleUpperCase(loc) + s.slice(1)

type Props = {
  t?: Traducteur
  loc?: string
  fuseau?: string
  logo?: Buffer | null
  booking: {
    id: string
    client_name: string
    client_email: string
    client_phone: string | null
    address: string
    lieu?: string | null
    scheduled_at: string
    is_smart_slot: boolean
    smart_discount: number
    booked_price: number | null
    vehicle_count: number
    is_professional: boolean
    company_name: string | null
    siret: string | null
    billing_address: string | null
    services: { name: string } | null
    washers: { name: string; phone: string | null } | null
    vehicles_detail?: { type: string; count: number; unit_price: number; label?: string; models?: string[]; addons?: ServiceAddon[] }[] | null
    selected_addons?: ServiceAddon[] | null
    status?: 'pending' | 'confirmed' | 'cancelled' | 'done'
    travel_fee?: number | null
    remise_laveur?: number | null
    acompte_montant?: number | null
    acompte_statut?: 'en_attente' | 'recu' | null
  }
}

type Rang = { nom: string; detail: string; montant: string; remise?: boolean }

export default function BookingPDF({ booking, t = sansTraduction, loc = 'fr-FR', fuseau = FUSEAU, logo = null }: Props) {
  const p = chargerPolices()
  const F = (g: 'reg' | 'semi' | 'bold' | 'titre') => fp(p, g)
  const s = StyleSheet.create({
    page: { backgroundColor: C.papier, ...F('reg'), fontSize: 10, color: C.encre, paddingTop: 30, paddingBottom: 58, paddingHorizontal: 30, lineHeight: 1.35 },
    carte: { backgroundColor: C.carte, borderWidth: 1, borderColor: C.filet, borderRadius: 16, paddingHorizontal: 36, paddingVertical: 32 },
  })

  const washer = booking.washers
  const date = new Date(booking.scheduled_at)
  const fmtDate = (o: Intl.DateTimeFormatOptions) => net(date.toLocaleDateString(loc, { timeZone: fuseau, ...o }))
  const jourLong = maj(fmtDate({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), loc)
  const heure = net(date.toLocaleTimeString(loc, { timeZone: fuseau, hour: '2-digit', minute: '2-digit' }))
  const emis = net(new Date().toLocaleDateString(loc, { timeZone: fuseau, day: 'numeric', month: 'long', year: 'numeric' }))
  const ref = booking.id.slice(0, 8).toUpperCase()

  const eur = (n: number) => net(new Intl.NumberFormat(loc, { style: 'currency', currency: 'EUR', minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n))

  const statut = booking.status ?? 'confirmed'
  const actif = statut === 'pending' || statut === 'confirmed'
  const titre = { pending: t('Demande de rendez-vous'), confirmed: t('Rendez-vous confirmé'), cancelled: t('Rendez-vous annulé'), done: t('Récapitulatif du rendez-vous') }[statut]
  const sousTitre = {
    pending: t('Votre prestataire doit encore confirmer ce rendez-vous.'),
    confirmed: booking.lieu === 'centre'
      ? t('{laveur} vous attend à l’adresse ci-dessous.', { laveur: washer?.name || t('Votre prestataire') })
      : t('{laveur} vient à l’adresse ci-dessous.', { laveur: washer?.name || t('Votre prestataire') }),
    cancelled: t('Ce rendez-vous a été annulé.'),
    done: '',
  }[statut]

  // Lignes : prestation par véhicule, options, déplacement, puis remises.
  const ajoutees = (booking.selected_addons ?? []).some(a => Number(a.price) > 0)
  const services = booking.services ?? (ajoutees ? null : { name: libellePrestations(booking, t('Lavage automobile')) })
  const lignes = lignesFacture({
    client_name: booking.client_name, client_email: booking.client_email, address: booking.address, lieu: booking.lieu,
    scheduled_at: booking.scheduled_at, is_professional: booking.is_professional, company_name: booking.company_name,
    siret: booking.siret, billing_address: booking.billing_address, booked_price: booking.booked_price,
    is_smart_slot: booking.is_smart_slot, smart_discount: booking.smart_discount, remise_laveur: booking.remise_laveur,
    vehicle_count: booking.vehicle_count, travel_fee: booking.travel_fee ?? null, vehicles_detail: booking.vehicles_detail ?? null,
    selected_addons: booking.selected_addons ?? null, services,
  })
  const nomService = services?.name ?? 'Prestation'
  const vehicules = (booking.vehicles_detail ?? []).filter(v => v.count > 0)
  const restes: string[] = []
  const utilises = new Set<number>()
  const modelesDe = (i: number) => (vehicules[i]?.models ?? []).map(m => m.trim()).filter(Boolean)

  const rangs: Rang[] = lignes.map(l => {
    let nom = l.designation
    let modeles: string[] = []
    const iv = vehicules.findIndex((v, k) => !utilises.has(k) && l.designation === `${nomService} — ${v.label ?? VEHICLE_LABELS[v.type] ?? v.type}` && l.quantite === v.count)
    if (iv >= 0) {
      utilises.add(iv)
      const v = vehicules[iv]
      // Laveur qui ne demande pas le type de véhicule : « — Véhicule » n'apprend rien.
      nom = v.type === 'vehicule' ? nomService : `${nomService} — ${v.label ?? (VEHICLE_LABELS[v.type] ? t(VEHICLE_LABELS[v.type]) : v.type)}`
      modeles = modelesDe(iv)
    } else if (l.designation === 'Frais de déplacement') nom = t('Frais de déplacement')
    else if (l.designation.startsWith('Option : ')) nom = t('Option : {nom}', { nom: l.designation.slice(9) })
    const detail = [...modeles, l.quantite > 1 ? `${l.quantite} × ${eur(l.prixUnitaireTtc)}` : ''].filter(Boolean).join(' · ')
    return { nom, detail, montant: eur(l.totalTtc) }
  })
  // Modèles de véhicules dont la ligne n'a pas pu être rattachée (lignes ramenées au total) : sous la première ligne.
  vehicules.forEach((v, k) => { if (!utilises.has(k) && modelesDe(k).length) restes.push(`${v.label ?? (VEHICLE_LABELS[v.type] ? t(VEHICLE_LABELS[v.type]) : v.type)} : ${modelesDe(k).join(', ')}`) })
  if (restes.length && rangs[0]) rangs[0].detail = [rangs[0].detail, ...restes].filter(Boolean).join(' · ')

  const brut = lignes.reduce((n, l) => n + l.totalTtc, 0)
  const remiseSmart = booking.is_smart_slot && Number(booking.smart_discount) > 0 ? Math.min(Number(booking.smart_discount), brut) : 0
  const remiseLaveur = Math.max(0, Number(booking.remise_laveur ?? 0))
  if (remiseSmart > 0) rangs.push({ nom: t('Créneau optimisé'), detail: '', montant: `−${eur(remiseSmart)}`, remise: true })
  if (remiseLaveur > 0) rangs.push({ nom: t('Remise de votre prestataire'), detail: '', montant: `−${eur(remiseLaveur)}`, remise: true })

  const total = montantPrevu({ booked_price: booking.booked_price, is_smart_slot: booking.is_smart_slot, smart_discount: booking.smart_discount, services: null })
  const acompte = Math.max(0, Number(booking.acompte_montant ?? 0))
  const acompteRecu = actif && acompte > 0 && booking.acompte_statut === 'recu'
  const acompteAttente = actif && acompte > 0 && booking.acompte_statut === 'en_attente'

  const lieu = adresseAvecLieu(booking.address, booking.lieu)
  const pro = booking.is_professional
  const coordonnees = [booking.client_email, booking.client_phone].filter(Boolean).join(' · ')
  const mention = statut === 'cancelled'
    ? t('Ce document n’est pas une facture.')
    : t('Ce document n’est pas une facture. Votre prestataire établit la facture une fois la prestation réalisée.')
  const couleurTitre = statut === 'cancelled' ? C.rouge : C.encre

  return (
    <Document title={net(`${titre} ${ref}`)} author={washer?.name ?? 'WashBoard'}>
      <Page size="A4" style={s.page}>
        <View style={s.carte}>

          {/* En-tête au nom du laveur */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, paddingRight: 20 }}>
              {/* eslint-disable-next-line jsx-a11y/alt-text -- Image de react-pdf, sans attribut alt */}
              {logo && <Image src={logo} style={{ width: 42, height: 42, objectFit: 'contain', borderRadius: 8, marginRight: 12 }} />}
              <View style={{ flex: 1 }}>
                <Text style={{ ...F('titre'), fontSize: 16, letterSpacing: -0.2, lineHeight: 1.2 }}>{net(washer?.name ?? '')}</Text>
                {washer?.phone ? <Text style={{ fontSize: 10, color: C.gris, marginTop: 2 }}>{net(washer.phone)}</Text> : null}
              </View>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Etiquette p={p} style={{ marginBottom: 2 }}>{t('Référence')}</Etiquette>
              <Text style={{ ...F('bold'), fontSize: 11, letterSpacing: 0.6 }}>{ref}</Text>
              <Text style={{ fontSize: 8.5, color: C.gris, marginTop: 5 }}>{net(`${t('Date d’émission')}${loc.startsWith('fr') ? ' ' : ''}: ${emis}`)}</Text>
            </View>
          </View>

          {/* Titre */}
          <View style={{ marginTop: 30, marginBottom: 20 }}>
            <Text style={{ ...F('titre'), fontSize: 26, lineHeight: 1.1, letterSpacing: -0.6, color: couleurTitre }}>{net(titre)}</Text>
            {sousTitre ? <Text style={{ fontSize: 11, color: C.gris, marginTop: 6 }}>{net(sousTitre)}</Text> : null}
          </View>

          {/* Quand / Où */}
          <View wrap={false} style={{ flexDirection: 'row', backgroundColor: C.papier, borderRadius: 12, paddingVertical: 16, paddingHorizontal: 18, marginBottom: 22 }}>
            <View style={{ width: '42%', paddingRight: 14 }}>
              <Etiquette p={p}>{t('Quand')}</Etiquette>
              <Text style={{ ...F('titre'), fontSize: 24, letterSpacing: -0.4, lineHeight: 1.1, textDecoration: statut === 'cancelled' ? 'line-through' : 'none', color: statut === 'cancelled' ? C.gris : C.encre }}>{heure}</Text>
              <Text style={{ ...F('semi'), fontSize: 10.5, marginTop: 4, color: statut === 'cancelled' ? C.gris : C.encre }}>{jourLong}</Text>
            </View>
            <View style={{ flex: 1, paddingLeft: 18, borderLeftWidth: 1, borderLeftColor: C.filet }}>
              <Etiquette p={p}>{t('Où')}</Etiquette>
              <Text style={{ ...F('semi'), fontSize: 12.5, lineHeight: 1.35, color: statut === 'cancelled' ? C.gris : C.encre }}>{net(enLignes(lieu))}</Text>
            </View>
          </View>

          {/* Client */}
          <View wrap={false} style={{ marginBottom: 24 }}>
            <Etiquette p={p}>{pro ? t('Client (Professionnel)') : t('Client')}</Etiquette>
            {pro && booking.company_name ? <Text style={{ ...F('bold'), fontSize: 12 }}>{net(booking.company_name)}</Text> : null}
            <Text style={{ ...(pro && booking.company_name ? F('reg') : F('bold')), marginTop: pro && booking.company_name ? 2 : 0, fontSize: pro && booking.company_name ? 10.5 : 12 }}>{net(booking.client_name)}</Text>
            {coordonnees ? <Text style={{ fontSize: 10, color: C.gris, marginTop: 2 }}>{net(coordonnees)}</Text> : null}
            {pro && booking.siret ? <Text style={{ fontSize: 10, color: C.gris, marginTop: 2 }}>{net(`${t('SIRET :')} ${booking.siret}`)}</Text> : null}
            {pro && booking.billing_address ? <Text style={{ fontSize: 10, color: C.gris, marginTop: 2 }}>{net(`${t('Facturation :')} ${booking.billing_address}`)}</Text> : null}
          </View>

          {/* Détail */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 6 }}>
            <Etiquette p={p} style={{ marginBottom: 0 }}>{t('Désignation')}</Etiquette>
            <Etiquette p={p} style={{ marginBottom: 0 }}>{t('Montant')}</Etiquette>
          </View>
          {rangs.map((r, i) => (
            <View key={i} wrap={false} style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: C.filet, paddingVertical: 11 }}>
              <View style={{ flex: 1, paddingRight: 16 }}>
                <Text style={{ ...F('semi'), fontSize: 11, color: r.remise ? C.ambre : C.encre }}>{net(r.nom)}</Text>
                {r.detail ? <Text style={{ fontSize: 9.5, color: C.gris, marginTop: 2 }}>{net(r.detail)}</Text> : null}
              </View>
              <Text style={{ ...F('semi'), fontSize: 11, color: r.remise ? C.ambre : C.encre, textAlign: 'right' }}>{r.montant}</Text>
            </View>
          ))}

          {/* Total */}
          <View wrap={false} style={{ borderTopWidth: acompteRecu ? 1 : 0, borderTopColor: C.filet, paddingTop: acompteRecu ? 7 : 0 }}>
            {acompteRecu && (
              <>
                <Ligne label={t('Total')} valeur={eur(total)} p={p} />
                <Ligne label={t('Acompte réglé')} valeur={`−${eur(Math.min(acompte, total))}`} p={p} />
              </>
            )}
            <View style={{ borderTopWidth: 2, borderTopColor: C.encre, marginTop: acompteRecu ? 9 : 0, paddingTop: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ ...F('bold'), fontSize: 11.5, lineHeight: 1.2, flex: 1, paddingRight: 12 }}>
                {net(!actif || acompteAttente ? t('Total') : acompteRecu ? t('Reste à régler sur place') : t('Total à régler sur place'))}
              </Text>
              <Text style={{ ...F('titre'), fontSize: 22, lineHeight: 1.2, letterSpacing: -0.4 }}>{eur(acompteRecu ? Math.max(0, total - acompte) : total)}</Text>
            </View>
            {acompteAttente && (
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12 }}>
                <Svg width={8} height={8} viewBox="0 0 8 8" style={{ marginRight: 6 }}><Circle cx={4} cy={4} r={4} fill={C.ambre} /></Svg>
                <Text style={{ fontSize: 9.5, color: C.ambre, ...F('semi') }}>{net(t('Acompte de {montant} en attente de règlement', { montant: eur(acompte) }))}</Text>
              </View>
            )}
          </View>

          {/* Mention */}
          <Text wrap={false} style={{ fontSize: 8.5, color: C.gris, marginTop: 24, lineHeight: 1.5 }}>{net(mention)}</Text>
        </View>

        {/* Pied : WashBoard n'apparaît qu'ici */}
        <Text fixed style={{ position: 'absolute', left: 30, bottom: 24, fontSize: 7.5, color: C.gris }}>{net(t('Ce récapitulatif a été généré automatiquement par WashBoard · Plateforme de réservation de prestations à domicile'))}</Text>
      </Page>
    </Document>
  )
}

function Etiquette({ children, style, p }: { children: string; style?: Style; p: Police }) {
  return <Text style={{ ...fp(p, 'bold'), fontSize: 7.5, letterSpacing: 1.1, textTransform: 'uppercase', color: C.gris, marginBottom: 5, ...style }}>{net(children)}</Text>
}

function Ligne({ label, valeur, p }: { label: string; valeur: string; p: Police }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
      <Text style={{ fontSize: 10.5, color: C.gris }}>{net(label)}</Text>
      <Text style={{ ...fp(p, 'semi'), fontSize: 10.5 }}>{valeur}</Text>
    </View>
  )
}
