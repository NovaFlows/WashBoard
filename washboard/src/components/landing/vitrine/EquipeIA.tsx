import Image from 'next/image'
import Link from 'next/link'
import { requiredPlanLabel } from '@/lib/plan'
import { AGENTS_IA } from '@/lib/ia/agents'
import { FICHES } from '@/lib/ia/equipe'
import { getT } from '@/lib/i18n/serveur'
import './equipeIA.css'

// « Mon équipe » sur la page d'accueil, montrée une fois ouverte à tous (lib/ia/ouverture.ts). Les visages sont les dessins de
// components/ia/Personnage.tsx, figés dans public/equipe-ia : la page n'a pas à charger de quoi les animer.
export default async function EquipeIA() {
  const t = await getT()
  return (
    <section className="section" id="equipe-ia">
      <div className="w">
        <p className="sur-titre"><span className="pt" />{t('Mon équipe')} <span className="badge badge-new">{t('Nouveau')}</span></p>
        <h2 className="h2">{t('Huit collègues IA qui connaissent ton activité.')}</h2>
        <p className="chapo">{t('Tu leur écris dans WashBoard, comme dans une messagerie. Léa te dit ce que tu as demain, Marc combien tu as encaissé, Malik quels clients rappeler. Rien ne change sans que tu valides.')}</p>
        <ul className="eq-grille">
          {AGENTS_IA.map(a => (
            <li key={a.id}>
              <Image src={`/equipe-ia/${a.id}.svg`} alt="" width={200} height={200} unoptimized />
              <b>{FICHES[a.id].prenom}</b>
              <span>{t(FICHES[a.id].metier)}</span>
            </li>
          ))}
        </ul>
        <p className="eq-note">{t('Compris dès l’offre {offre}, avec une limite d’utilisation par jour. Tu as déjà Claude ou ChatGPT ? Connecte-le et gère WashBoard en lui parlant.', { offre: requiredPlanLabel('assistants_ia') })}{' '}<Link href="/blog/assistant-ia-laveur-auto">{t('Voir ce que l’IA fait pour un laveur auto')}</Link></p>
      </div>
    </section>
  )
}
