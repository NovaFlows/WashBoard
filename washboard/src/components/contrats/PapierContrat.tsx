/* eslint-disable @next/next/no-img-element -- logo du laveur, de taille inconnue, sur une feuille imprimée */
import { SIGNATURE_HAUTEUR, SIGNATURE_LARGEUR, tailleNom, type Papier } from '@/lib/contrats'

// La feuille du contrat, telle que le PDF la rend (ContratPDF). Toujours blanche, même sur une page sombre, et en français : c'est
// le document signé.

const Trace = ({ d }: { d: string }) => <svg viewBox={`0 0 ${SIGNATURE_LARGEUR} ${SIGNATURE_HAUTEUR}`} className="mx-auto h-[54px] max-w-full" fill="none" stroke="#1b3a8a" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>

export default function PapierContrat({ papier, signature = null, signeNom = null, className = '' }: { papier: Papier; signature?: string | null; signeNom?: string | null; className?: string }) {
  const { vendeur, client } = papier
  const coordonnees = [vendeur.adresse, vendeur.telephone, vendeur.siret && `SIRET ${vendeur.siret}`].filter(Boolean)
  return <article lang="fr" className={`@container bg-white px-6 pt-6 pb-6 text-[#16161a] sm:px-8 sm:pt-8 ${className}`}>
    <header className="flex flex-col gap-2.5 border-b-[3px] pb-4 @md:flex-row @md:items-start @md:justify-between @md:gap-4" style={{ borderColor: vendeur.couleur ?? '#16161a' }}>
      <div className="flex min-w-0 items-center gap-2.5">
        {vendeur.logoUrl && <img src={vendeur.logoUrl} alt="" className="h-11 w-11 shrink-0 object-contain" />}
        <span className="min-w-0 font-extrabold leading-tight tracking-tight break-words" style={{ fontSize: tailleNom(vendeur.nom, 195, 22, 11) }}>{vendeur.nom}</span>
      </div>
      <div className="text-[11px] @md:max-w-[40%] @md:text-right leading-relaxed text-[#5f5f69]">{coordonnees.map(l => <p key={l}>{l}</p>)}</div>
    </header>
    <h2 className="mt-5 text-[21px] font-bold leading-tight tracking-tight text-[#16161a]">{papier.titre}</h2>
    <p className="mt-1 text-[12px] leading-relaxed text-[#5f5f69]">Entre {vendeur.nom} et <b className="text-[#16161a]">{client.entreprise || client.nom}</b>{client.entreprise && client.entreprise !== client.nom ? `, représenté par ${client.nom}` : ''}, {client.adresse}</p>
    <ol className="mt-4 space-y-3">{papier.articles.map((a, i) => <li key={i}>
      <p className="text-[13px] font-bold">{i + 1}. {a.titre}</p>
      <p className="whitespace-pre-line break-words text-[12.5px] leading-snug text-[#3a3a42]">{a.texte}</p>
    </li>)}</ol>
    <div className="mt-6 grid grid-cols-2 gap-3 text-[11px] text-[#5f5f69]">
      {[[vendeur.nom, papier.signatureLaveur], [signeNom ?? 'Le client', signature]].map(([qui, trace], i) =>
        <div key={i} className="min-h-[88px] min-w-0 rounded-md border border-[#d9d9de] p-2"><p className="truncate">{qui}</p>{trace && <Trace d={trace} />}</div>)}
    </div>
  </article>
}
