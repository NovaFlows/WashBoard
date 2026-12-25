import { Document, Page, Text, View, StyleSheet, Image } from '@react-pdf/renderer'
import { identifiantAffiche, libelleCourtIdentifiant, mentionFranchiseTva, mentionRetardPaiement, paysFacturation, prixHt, type FactureContenu } from '@/lib/facture'
import { FUSEAU } from '@/lib/dateUtils'
import { sansTraduction, type Traducteur } from '@/lib/i18n/traduire'

// Facture d'un laveur à son client, rendue depuis le contenu figé à
// l'émission (`bookings.facture_contenu`) : elle reste identique même si le
// laveur change ensuite d'adresse, de nom ou de prix.
//
// Sert aussi aux documents écrits à la main (`documents.contenu`, voir
// `lib/documents.ts`), facture comme DEVIS : même mise en page, même contenu,
// seuls changent le titre, la validité et les mentions du bas. Deux gabarits
// auraient divergé au premier changement de mentions obligatoires.
//
// Mise en page volontairement classique — celle d'une facture d'artisan :
// papier blanc, une seule couleur (celle de la marque du laveur, sur un filet),
// pas de bandeaux ni de titres en capitales espacées.

const ENCRE = '#1e293b'
const GRIS = '#64748b'
const FILET = '#e2e8f0'

const s = StyleSheet.create({
  page:        { fontFamily: 'Helvetica', fontSize: 9.5, color: ENCRE, paddingTop: 44, paddingBottom: 72, paddingHorizontal: 48, lineHeight: 1.35 },
  entete:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  identite:    { flexDirection: 'row', alignItems: 'flex-start', flex: 1, paddingRight: 24 },
  logo:        { width: 56, height: 56, objectFit: 'contain', marginRight: 14 },
  nom:         { fontSize: 14, fontFamily: 'Helvetica-Bold', marginBottom: 3 },
  ligne:       { fontSize: 8.5, color: GRIS },
  titre:       { fontSize: 22, fontFamily: 'Helvetica-Bold', textAlign: 'right', lineHeight: 1, marginBottom: 10 },
  meta:        { fontSize: 9, color: GRIS, textAlign: 'right', marginTop: 1 },
  metaFort:    { fontFamily: 'Helvetica-Bold', color: ENCRE },
  accent:      { height: 2, marginTop: 20, marginBottom: 22 },
  blocs:       { flexDirection: 'row', marginBottom: 26 },
  bloc:        { flex: 1, paddingRight: 16 },
  etiquette:   { fontSize: 8.5, color: GRIS, marginBottom: 5 },
  fort:        { fontFamily: 'Helvetica-Bold', fontSize: 10.5, marginBottom: 2 },
  tete:        { flexDirection: 'row', paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: ENCRE },
  teteTxt:     { fontSize: 8.5, color: GRIS },
  rang:        { flexDirection: 'row', paddingVertical: 7, borderBottomWidth: 0.5, borderBottomColor: FILET },
  cDesig:      { flex: 1, paddingRight: 8 },
  cQte:        { width: 32, textAlign: 'right' },
  cPu:         { width: 80, textAlign: 'right' },
  cTot:        { width: 80, textAlign: 'right' },
  totaux:      { alignSelf: 'flex-end', width: 220, marginTop: 12 },
  totRang:     { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2.5 },
  totFinal:    { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: ENCRE, paddingTop: 6, marginTop: 4 },
  totFinalTxt: { fontFamily: 'Helvetica-Bold', fontSize: 11.5 },
  note:        { marginTop: 26, fontSize: 9, lineHeight: 1.5 },
  accord:      { marginTop: 26, borderWidth: 0.5, borderColor: FILET, borderRadius: 3, padding: 12 },
  accordTitre: { fontSize: 9, fontFamily: 'Helvetica-Bold', marginBottom: 3 },
  accordAide:  { fontSize: 8, color: GRIS, marginBottom: 26 },
  signature:   { flexDirection: 'row', justifyContent: 'space-between' },
  signCase:    { width: 200, borderTopWidth: 0.5, borderTopColor: FILET, paddingTop: 4, fontSize: 7.5, color: GRIS },
  mentions:    { marginTop: 34, fontSize: 8, color: GRIS, lineHeight: 1.55 },
  pied:        { position: 'absolute', bottom: 30, left: 48, right: 48, fontSize: 7.5, color: '#94a3b8', textAlign: 'center', borderTopWidth: 0.5, borderTopColor: FILET, paddingTop: 8 },
})

// Pas de `toLocaleString` : l'espace fine insécable qu'il insère n'existe pas
// dans la police Helvetica du PDF et s'afficherait comme un caractère cassé.
const euros = (n: number) => `${n.toFixed(2).replace('.', ',')} €`

const jourEn = (loc: string, iso: string) =>
  new Date(iso).toLocaleDateString(loc, { timeZone: FUSEAU, day: 'numeric', month: 'long', year: 'numeric' })

const heureEn = (loc: string, iso: string) =>
  new Date(iso).toLocaleTimeString(loc, { timeZone: FUSEAU, hour: '2-digit', minute: '2-digit' })

type Props = { numero: string; emiseLe: string; contenu: FactureContenu; logo?: Buffer | null; t?: Traducteur; loc?: string }

export default function FacturePDF({ numero, emiseLe, contenu, logo, t = sansTraduction, loc = 'fr-FR' }: Props) {
  const jour = (iso: string) => jourEn(loc, iso)
  // Un jour seul (`YYYY-MM-DD`) : midi UTC, sinon la conversion vers Paris peut
  // reculer d'une journée et un devis paraîtrait expirer la veille.
  const jourSeul = (date: string) => jour(`${date}T12:00:00.000Z`)
  // La date d'une prestation planifiée porte une heure ; celle d'un devis, non.
  const quandPrestation = (iso: string) =>
    iso.length <= 10 ? t('Le {jour}', { jour: jourSeul(iso) }) : t('Le {jour} à {heure}', { jour: jour(iso), heure: heureEn(loc, iso) })
  const { vendeur, client, prestation, lignes, remiseTtc, totaux } = contenu
  const devis = contenu.genre === 'devis'
  const devisPro = devis && client.professionnel
  const contact = client.entreprise && client.entreprise.trim().toLowerCase() !== client.nom.trim().toLowerCase() ? client.nom : null
  const franchise = vendeur.regimeTva === 'franchise'
  const ht = (ttc: number) => prixHt(ttc, vendeur.regimeTva, vendeur.tauxTva)
  const taux = String(vendeur.tauxTva).replace('.', ',')
  const couleur = vendeur.couleur && /^#[0-9a-f]{6}$/i.test(vendeur.couleur) ? vendeur.couleur : ENCRE
  const mentionsSociete = vendeur.statut === 'societe'
    ? [vendeur.formeJuridique, vendeur.capital ? t('au capital de {capital}', { capital: vendeur.capital }) : null, vendeur.immatriculation]
        .filter(Boolean).join(' · ')
    : ''

  return (
    <Document title={`${devis ? t('Devis') : t('Facture')} ${numero}`} author={vendeur.nomLegal}>
      <Page size="A4" style={s.page}>

        {/* Laveur à gauche, numéro et date à droite */}
        <View style={s.entete}>
          <View style={s.identite}>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- image d'un PDF, sans attribut alt */}
            {logo ? <Image style={s.logo} src={{ data: logo, format: 'png' }} /> : null}
            <View style={{ flex: 1 }}>
              <Text style={s.nom}>{vendeur.nomCommercial}</Text>
              {vendeur.nomLegal !== vendeur.nomCommercial ? <Text style={s.ligne}>{vendeur.nomLegal}</Text> : null}
              {mentionsSociete ? <Text style={s.ligne}>{mentionsSociete}</Text> : null}
              <Text style={s.ligne}>{vendeur.adresse}</Text>
              <Text style={s.ligne}>{t(libelleCourtIdentifiant(vendeur.siret))} {identifiantAffiche(vendeur.siret)}</Text>
              {vendeur.numeroTva ? <Text style={s.ligne}>{/^CHE/i.test(vendeur.numeroTva) ? t('N° de TVA') : t('TVA intracommunautaire')} {vendeur.numeroTva}</Text> : null}
              {vendeur.telephone ? <Text style={s.ligne}>{vendeur.telephone}</Text> : null}
            </View>
          </View>
          <View>
            <Text style={s.titre}>{devisPro ? t('Devis professionnel') : devis ? t('Devis') : t('Facture')}</Text>
            <Text style={s.meta}>{t('N°')} <Text style={s.metaFort}>{numero}</Text></Text>
            <Text style={s.meta}>{devis ? t('Établi le {jour}', { jour: jour(emiseLe) }) : t('Émise le {jour}', { jour: jour(emiseLe) })}</Text>
            {devis && contenu.valableJusquau ? (
              <Text style={s.meta}>{t('Valable jusqu’au')} <Text style={s.metaFort}>{jourSeul(contenu.valableJusquau)}</Text></Text>
            ) : null}
          </View>
        </View>

        <View style={[s.accent, { backgroundColor: couleur }]} />

        {/* Client et prestation */}
        <View style={s.blocs}>
          <View style={s.bloc}>
            <Text style={s.etiquette}>{devisPro ? t('Client professionnel') : t('Facturé à')}</Text>
            {client.entreprise ? <Text style={s.fort}>{client.entreprise}</Text> : null}
            {client.entreprise ? null : <Text style={s.fort}>{client.nom}</Text>}
            {contact ? <Text>{devisPro ? t('À l’attention de {nom}', { nom: contact }) : contact}</Text> : null}
            {client.adresseFacturation ? <Text>{client.adresseFacturation}</Text> : null}
            {client.siret ? <Text>{t(libelleCourtIdentifiant(client.siret))} {identifiantAffiche(client.siret)}</Text>
              : client.siren ? <Text>SIREN {client.siren}</Text> : null}
            {client.email ? <Text style={{ color: GRIS }}>{client.email}</Text> : null}
            {client.telephone ? <Text style={{ color: GRIS }}>{client.telephone}</Text> : null}
          </View>
          <View style={s.bloc}>
            <Text style={s.etiquette}>{t('Prestation')}</Text>
            <Text>{t(prestation.nature)}</Text>
            {/* Un devis chiffre un travail qui n'a pas encore de date : le dire vaut mieux
                que d'imprimer la date du jour, que le client lirait comme un rendez-vous. */}
            <Text>{prestation.date ? quandPrestation(prestation.date) : t('Date à convenir')}</Text>
            {prestation.lieu ? <Text>{prestation.lieu.startsWith('Centre auto · ') ? t('Centre auto · {adresse}', { adresse: prestation.lieu.slice('Centre auto · '.length) }) : prestation.lieu}</Text> : null}
          </View>
        </View>

        {/* Détail */}
        <View style={s.tete}>
          <Text style={[s.teteTxt, s.cDesig]}>{t('Désignation')}</Text>
          <Text style={[s.teteTxt, s.cQte]}>{t('Qté')}</Text>
          <Text style={[s.teteTxt, s.cPu]}>{franchise ? t('Prix unitaire') : t('Prix unitaire HT')}</Text>
          <Text style={[s.teteTxt, s.cTot]}>{franchise ? t('Montant') : t('Montant HT')}</Text>
        </View>
        {lignes.map((l, i) => (
          <View key={i} style={s.rang}>
            <Text style={s.cDesig}>{l.designation}</Text>
            <Text style={s.cQte}>{l.quantite}</Text>
            <Text style={s.cPu}>{euros(ht(l.prixUnitaireTtc))}</Text>
            <Text style={s.cTot}>{euros(ht(l.totalTtc))}</Text>
          </View>
        ))}
        {remiseTtc > 0 ? (
          <View style={s.rang}>
            {/* Sur une facture de réservation, la remise ne peut venir que du créneau
                optimisé, et le client l'a vue nommée ainsi en réservant. Sur un document
                écrit à la main, c'est une remise, point. */}
            <Text style={s.cDesig}>{contenu.libelleRemise ? t(contenu.libelleRemise) : (contenu.genre ? t('Remise') : t('Remise créneau optimisé'))}</Text>
            <Text style={s.cQte}>1</Text>
            <Text style={s.cPu}>{euros(-ht(remiseTtc))}</Text>
            <Text style={s.cTot}>{euros(-ht(remiseTtc))}</Text>
          </View>
        ) : null}

        {/* Totaux */}
        <View style={s.totaux}>
          {franchise ? null : (
            <>
              <View style={s.totRang}><Text>{t('Total HT')}</Text><Text>{euros(totaux.ht)}</Text></View>
              <View style={s.totRang}><Text>{t('TVA {taux} %', { taux })}</Text><Text>{euros(totaux.tva)}</Text></View>
            </>
          )}
          <View style={s.totFinal}>
            <Text style={s.totFinalTxt}>{franchise ? t('Total') : t('Total TTC')}</Text>
            <Text style={s.totFinalTxt}>{euros(totaux.ttc)}</Text>
          </View>
        </View>

        {/* Mot du laveur : conditions, accès au chantier, délai d'intervention */}
        {contenu.note ? <Text style={s.note}>{contenu.note}</Text> : null}

        {/* Le devis ne vaut rien tant que le client ne l'a pas signé : la case est
            l'objet même du document, elle ne peut pas être une mention en petit. */}
        {devis ? (
          <View style={s.accord} wrap={false}>
            <Text style={s.accordTitre}>{t('Bon pour accord')}</Text>
            <Text style={s.accordAide}>
              {devisPro ? t('Pour accepter ce devis, retournez-le daté, signé et tamponné au nom de l’entreprise, avec la mention « Bon pour accord ».')
                : t('Pour accepter ce devis, retournez-le daté et signé, avec la mention « Bon pour accord ».')}
            </Text>
            <View style={s.signature}>
              <Text style={s.signCase}>{devisPro ? t('Date, nom et fonction du signataire') : t('Date')}</Text>
              <Text style={s.signCase}>{devisPro ? t('Signature et cachet de l’entreprise') : t('Signature du client')}</Text>
            </View>
          </View>
        ) : null}

        {/* Mentions obligatoires */}
        <View style={s.mentions}>
          {franchise ? <Text>{mentionFranchiseTva(paysFacturation({ facture_numero_tva: vendeur.numeroTva, facture_siret: vendeur.siret, phone: vendeur.telephone }), t)}</Text> : null}
          {devis ? (
            <>
              <Text>{t('Devis gratuit et sans engagement. Prix garantis jusqu’à la date de validité indiquée.')}</Text>
              <Text>{t('Paiement comptant le jour de la prestation.')}</Text>
            </>
          ) : (
            <Text>{t('Paiement comptant le jour de la prestation. Pas d’escompte pour paiement anticipé.')}</Text>
          )}
          {client.professionnel ? (
            <Text>
              {mentionRetardPaiement(paysFacturation({ facture_numero_tva: vendeur.numeroTva, facture_siret: vendeur.siret, phone: vendeur.telephone }), t)}
            </Text>
          ) : null}
        </View>

        <Text style={s.pied} fixed>
          {vendeur.nomLegal} · {t(libelleCourtIdentifiant(vendeur.siret))} {identifiantAffiche(vendeur.siret)} · {vendeur.adresse}
        </Text>

      </Page>
    </Document>
  )
}
