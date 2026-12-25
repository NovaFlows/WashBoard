import { Document, Image, Page, Path, StyleSheet, Svg, Text, View } from '@react-pdf/renderer'
import { SIGNATURE_HAUTEUR, SIGNATURE_LARGEUR, partiesDuContrat, tailleNom, type Papier } from '@/lib/contrats'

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
  articlePro: { marginTop: 7, paddingTop: 6, borderTopWidth: 0.5, borderTopColor: FILET },
  parties: { flexDirection: 'row', marginTop: 12, marginBottom: 4, borderWidth: 0.5, borderColor: '#cbd5e1' },
  partie: { width: '50%', padding: 10 },
  role: { fontSize: 8.5, color: GRIS },
  partieNom: { fontSize: 11.5, fontFamily: 'Helvetica-Bold', marginTop: 1, marginBottom: 2 },
  partieLigne: { fontSize: 9 },
  pour: { fontFamily: 'Helvetica-Bold', color: ENCRE },
  articleTitre: { fontSize: 10.5, fontFamily: 'Helvetica-Bold', marginBottom: 2 },
  signatures: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 28 },
  case: { width: '48%', borderWidth: 0.5, borderColor: FILET, borderRadius: 3, padding: 9, minHeight: 96, fontSize: 8.5, color: GRIS },
  pagePro: { paddingTop: 32, paddingBottom: 44, fontSize: 9.5, lineHeight: 1.38 },
  pied: { position: 'absolute', bottom: 24, left: 52, right: 52, fontSize: 7.5, lineHeight: 1, color: '#94a3b8', textAlign: 'center' },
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
  const parties = papier.pro ? partiesDuContrat(papier) : null
  return <Document title={papier.titre} author={vendeur.nom}>
    <Page size="A4" style={parties ? [s.page, s.pagePro] : s.page}>
      <View style={[s.entete, { borderBottomColor: vendeur.couleur ?? ENCRE }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, paddingRight: 20 }}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- image d'un PDF, sans attribut alt */}
          {logo ? <Image style={s.logo} src={{ data: logo, format: 'png' }} /> : null}
          <Text style={[s.nom, { fontSize: tailleNom(vendeur.nom, 180, 17) }]} hyphenationCallback={mot => [mot]}>{vendeur.nom}</Text>
        </View>
        {parties ? null : <View style={{ maxWidth: 220 }}>
          {vendeur.adresse ? <Text style={s.coord}>{vendeur.adresse}</Text> : null}
          {vendeur.telephone ? <Text style={s.coord}>{propre(vendeur.telephone)}</Text> : null}
          {vendeur.siret ? <Text style={s.coord}>SIRET {vendeur.siret}</Text> : null}
        </View>}
      </View>
      <Text style={parties ? [s.titre, { marginTop: 16 }] : s.titre}>{papier.titre}</Text>
      {parties ? <View style={s.parties} wrap={false}>{parties.map((p, i) => <View key={p.role} style={[s.partie, i ? { borderLeftWidth: 0.5, borderLeftColor: '#cbd5e1' } : {}]}>
        <Text style={s.role}>{p.role}</Text>
        <Text style={s.partieNom}>{p.nom}</Text>
        {p.lignes.map(l => <Text key={l} style={s.partieLigne}>{propre(l)}</Text>)}
      </View>)}</View>
      : <Text style={s.entre}>Entre {vendeur.nom} et {client.entreprise && client.entreprise !== client.nom ? `${client.entreprise}, représenté par ${client.nom}` : client.nom}, {client.adresse}</Text>}
      {papier.articles.map((a, i) => <View key={i} style={parties ? s.articlePro : s.article} wrap={false}>
        <Text style={s.articleTitre}>{parties ? `Article ${i + 1}. ` : `${i + 1}. `}{a.titre}</Text>
        <Text>{propre(a.texte).replace(/ (?=[€;:%])/g, '\u00a0')}</Text>
      </View>)}
      <View style={[s.signatures, parties ? { marginTop: 14 } : {}]} wrap={false}>
        <View style={s.case}>{parties ? <Text style={s.pour}>Pour {parties[0].nom}</Text> : null}<Text>{vendeur.nom}</Text>{papier.signatureLaveur ? <Trace d={papier.signatureLaveur} /> : null}</View>
        <View style={s.case}>
          {parties ? <Text style={s.pour}>Pour {parties[1].nom}</Text> : null}
          <Text>{signeNom ?? 'Le client'}{parties && client.fonction ? `, ${client.fonction}` : ''}</Text>
          {signature ? <Trace d={signature} /> : null}
          {signeLe ? <Text style={{ fontSize: 7.5, marginTop: 4 }}>Signé en ligne le {signeLe}</Text> : null}
        </View>
      </View>
      {/* Texte simple : avec `render`, la ligne disparaît du PDF. */}
      <Text style={s.pied} fixed>Contrat {reference}</Text>
    </Page>
  </Document>
}
