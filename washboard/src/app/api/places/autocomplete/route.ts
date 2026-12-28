import { NextRequest, NextResponse } from 'next/server'
import { fetchGoogleMaps } from '@/lib/googleMaps'
import { refusSiQuotaMapsDepasse } from '@/lib/publicApiGuard'
import { melanger } from '@/lib/placesMelange'

type Prediction = { description: string; place_id: string }
type Reponse = { status?: string; error_message?: string; predictions?: Prediction[] }

export async function GET(req: NextRequest) {
  // Chaque appel de cette route coûte de l'argent chez Google : plafond partagé, voir publicApiGuard.
  const refus = refusSiQuotaMapsDepasse(req)
  if (refus) return refus

  const q = req.nextUrl.searchParams.get('q')
  if (!q || q.trim().length < 3) return NextResponse.json({ suggestions: [] })

  // Jeton de session : Google facture alors la saisie entière + le détail final
  // comme UNE unité, au lieu de facturer chaque frappe séparément.
  const session = req.nextUrl.searchParams.get('session')

  // Google n'accepte que 5 pays au plus dans `components` (au-delà : INVALID_REQUEST, donc plus aucune
  // suggestion — panne vue en prod le 2026-11-16 avec 7 pays). Trois groupes :
  //  - les pays courants ;
  //  - l'outre-mer : pour Google, la Guyane (gf), la Guadeloupe (gp), la Martinique (mq), la Réunion (re) et
  //    Mayotte (yt) sont des PAYS À PART, que « country:fr » n'inclut pas. Sans eux, un laveur de Cayenne ne
  //    trouvait aucune adresse (retour d'un client de Guyane, 2026-12-28) ;
  //  - le repli (Espagne, Canada), seulement si rien n'est sorti des deux autres.
  // Les deux premiers sont interrogés ensemble : l'outre-mer ne peut pas servir de simple repli, car une
  // saisie comme « avenue de Gaulle Kourou » trouve toujours quelque chose en métropole et ne tomberait
  // donc jamais jusque-là.
  const COURANTS = 'country:fr|country:be|country:ch|country:lu|country:de'
  const OUTRE_MER = 'country:gf|country:gp|country:mq|country:re|country:yt'
  const REPLI = 'country:es|country:ca'
  const appeler = (pays: string) =>
    fetchGoogleMaps<Reponse>(
      `https://maps.googleapis.com/maps/api/place/autocomplete/json` +
        `?input=${encodeURIComponent(q.trim())}&language=fr&components=${pays}` +
        (session ? `&sessiontoken=${encodeURIComponent(session)}` : ''),
      'places.autocomplete',
    )

  const [courants, outreMer] = await Promise.all([appeler(COURANTS), appeler(OUTRE_MER)])
  let predictions = melanger(courants?.predictions ?? [], outreMer?.predictions ?? [])
  if (!predictions.length) predictions = (await appeler(REPLI))?.predictions ?? []
  const suggestions = predictions.map(p => ({
    label: p.description,
    placeId: p.place_id,
  }))

  return NextResponse.json({ suggestions })
}
