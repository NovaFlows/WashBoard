import { Document, Image, Page, Path, StyleSheet, Svg, Text, View } from '@react-pdf/renderer'
import { SIGNATURE_HAUTEUR, SIGNATURE_LARGEUR, tailleNom, type Papier } from '@/lib/contrats'

// Le contrat signé, rendu depuis la feuille figée à l'envoi (`contrats.papier`). Même mise en page que `PapierContrat` à l'écran.

const ENCRE = '#1e293b', GRIS = '#64748b', FILET = '#e2e8f0', BLEU = '#1b3a8a'

const s = StyleSheet.create({
  page: { fontFamily: 'Helvetica', fontSize: 10, color: ENCRE, paddingTop: 44, paddingBottom: 64, paddingHorizontal: 52, lineHeight: 1.45 },
  entete: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingBottom: 14, borderBottomWidth: 2 },
  logo: { width: 54, height: 54, objectFit: 'contain', marginRight: 12 },
  nom: { fontFamily: 'Helvetica-Bold', flex: 1, lineHeight: 1.2 },
  coord: { fontSize: 8.5, color: GRIS, textAlign: 'right' },
  titre: { fontSize: 20, fontFamily: 'Helvetica-Bold', marginTop: 24, lineHeight: 1.2 },
  entre: { fontSize: 9.5, color: GRIS, marginTop: 6 },
  article: { marginTop: 13 },
  articleTitre: { fontSize: 10.5, fontFamily: 'Helvetica-Bold', marginBottom: 2 },
  signatures: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 28 },
  case: { width: '48%', borderWidth: 0.5, borderColor: FILET, borderRadius: 3, padding: 9, minHeight: 96, fontSize: 8.5, color: GRIS },
  pied: { position: 'absolute', bottom: 28, left: 52, right: 52, fontSize: 7.5, color: '#94a3b8', textAlign: 'center' },
})

// Helvetica n'a ni espace fine insécable ni caractères rares : ils s'afficheraient cassés.
const propre = (t: string) => t.replace(/[  ]/g, ' ')

const Trace = ({ d }: { d: string }) => <Svg viewBox={`0 0 ${SIGNATURE_LARGEUR} ${SIGNATURE_HAUTEUR}`} style={{ width: 150, height: 56, alignSelf: 'center', marginTop: 4 }}>
  <Path d={d} stroke={BLEU} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
</Svg>

export default function ContratPDF({ papier, logo, signature, signeNom, signeLe, reference }: {
  papier: Papier; logo?: Buffer | null; signature: string | null; signeNom: string | null; signeLe: string | null; reference: string
}) {
  const { vendeur, client } = papier
  return <Document title={papier.titre} author={vendeur.nom}>
    <Page size="A4" style={s.page}>
      <View style={[s.entete, { borderBottomColor: vendeur.couleur ?? ENCRE }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, paddingRight: 20 }}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- image d'un PDF, sans attribut alt */}
          {logo ? <Image style={s.logo} src={{ data: logo, format: 'png' }} /> : null}
          <Text style={[s.nom, { fontSize: tailleNom(vendeur.nom, 180, 17) }]} hyphenationCallback={mot => [mot]}>{vendeur.nom}</Text>
        </View>
        <View style={{ maxWidth: 220 }}>
          {vendeur.adresse ? <Text style={s.coord}>{vendeur.adresse}</Text> : null}
          {vendeur.telephone ? <Text style={s.coord}>{propre(vendeur.telephone)}</Text> : null}
          {vendeur.siret ? <Text style={s.coord}>SIRET {vendeur.siret}</Text> : null}
        </View>
      </View>
      <Text style={s.titre}>{papier.titre}</Text>
      <Text style={s.entre}>Entre {vendeur.nom} et {client.entreprise && client.entreprise !== client.nom ? `${client.entreprise}, représenté par ${client.nom}` : client.nom}, {client.adresse}</Text>
      {papier.articles.map((a, i) => <View key={i} style={s.article} wrap={false}>
        <Text style={s.articleTitre}>{i + 1}. {a.titre}</Text>
        <Text>{propre(a.texte)}</Text>
      </View>)}
      <View style={s.signatures} wrap={false}>
        <View style={s.case}><Text>{vendeur.nom}</Text>{papier.signatureLaveur ? <Trace d={papier.signatureLaveur} /> : null}</View>
        <View style={s.case}>
          <Text>{signeNom ?? 'Le client'}</Text>
          {signature ? <Trace d={signature} /> : null}
          {signeLe ? <Text style={{ fontSize: 7.5, marginTop: 4 }}>Signé en ligne le {signeLe}</Text> : null}
        </View>
      </View>
      <Text style={s.pied} fixed render={({ pageNumber, totalPages }) => `Contrat ${reference} · page ${pageNumber}/${totalPages}`} />
    </Page>
  </Document>
}
