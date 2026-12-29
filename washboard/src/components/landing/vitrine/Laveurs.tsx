import { getT } from '@/lib/i18n/serveur'
import FlechesLaveurs from './FlechesLaveurs'

type Image = { largeur: number; hauteur: number }
type Logo = { fichier: string; nom: string | null; image: Image; clair?: Image; sombre?: Image }

// Logos affichés avec l'accord des laveurs, détourés (public/landing/laveurs). `clair` : variante
// « autocollant » à contour bleu de la marque pour le mode clair, quand le logo a du blanc qui disparaîtrait sur la page ;
// `sombre` : l'inverse, contour blanc pour le mode sombre quand le logo est foncé.
export const LOGOS_LAVEURS: readonly Logo[] = [
  { fichier: 'my-clean', nom: 'My Clean', image: { largeur: 170, hauteur: 160 }, clair: { largeur: 169, hauteur: 160 } },
  { fichier: 'street-clean-car-91', nom: 'Street Clean Car 91', image: { largeur: 161, hauteur: 160 } },
  { fichier: 'automaclean', nom: 'AutomaClean', image: { largeur: 360, hauteur: 141 } },
  { fichier: 'paint-etrier-77', nom: 'Paint Étrier 77', image: { largeur: 126, hauteur: 160 }, clair: { largeur: 127, hauteur: 160 } },
  { fichier: 'chat-lavage', nom: null, image: { largeur: 158, hauteur: 160 } },
  { fichier: 'maxicleaning', nom: 'MaxiCleaning', image: { largeur: 288, hauteur: 170 }, clair: { largeur: 288, hauteur: 170 } },
  { fichier: 'jm-autoclean-a9a8', nom: 'JM AutoClean', image: { largeur: 263, hauteur: 170 } },
  { fichier: 'iddetailing-22ff', nom: 'IDdetailing', image: { largeur: 249, hauteur: 170 }, sombre: { largeur: 249, hauteur: 170 } },
  { fichier: 'gl-nettoyage', nom: 'GL NETTOYAGE', image: { largeur: 203, hauteur: 170 } },
  { fichier: 'auracar', nom: 'AuraCar', image: { largeur: 224, hauteur: 170 }, clair: { largeur: 224, hauteur: 170 } },
  { fichier: 'helios-clean-auto', nom: 'Hélios Clean Auto', image: { largeur: 254, hauteur: 170 }, sombre: { largeur: 254, hauteur: 170 } },
  { fichier: 'coup-d-eclat-d14e', nom: 'Coup d’Éclat', image: { largeur: 104, hauteur: 170 } },
  { fichier: 'cleanli', nom: 'Clean’LI', image: { largeur: 370, hauteur: 156 }, sombre: { largeur: 370, hauteur: 156 } },
  { fichier: 'ju-diag-auto-renov-bbba', nom: 'Ju Diag Auto Renov', image: { largeur: 370, hauteur: 126 } },
  { fichier: 'track-detailing-auto', nom: 'Track Detailing Auto', image: { largeur: 370, hauteur: 162 }, clair: { largeur: 370, hauteur: 162 } },
  { fichier: 'hb-clean-fe2e', nom: 'HB CLEAN', image: { largeur: 329, hauteur: 170 } },
  { fichier: 'maestro-lavage-auto-2c9c', nom: 'Maestro Lavage Auto', image: { largeur: 370, hauteur: 137 }, clair: { largeur: 370, hauteur: 137 } },
  { fichier: 'tsuya', nom: 'Tsuya', image: { largeur: 279, hauteur: 170 }, clair: { largeur: 279, hauteur: 170 } },
  { fichier: 'tccleaning93-7cb1', nom: 'Tccleaning93', image: { largeur: 341, hauteur: 170 } },
  { fichier: 'sharmdetail-0fe8', nom: 'SharmDetail', image: { largeur: 242, hauteur: 170 }, clair: { largeur: 242, hauteur: 170 } },
  { fichier: 'm13detailab-252e', nom: 'M13DETAILAB', image: { largeur: 175, hauteur: 170 } },
  { fichier: 'nuva-nettoyage-a6a1', nom: 'Nuva', image: { largeur: 254, hauteur: 170 }, clair: { largeur: 254, hauteur: 170 } },
  { fichier: 'cleancar-0460', nom: 'CleanCar', image: { largeur: 266, hauteur: 170 } },
  { fichier: 'azura', nom: 'Azura', image: { largeur: 272, hauteur: 170 }, clair: { largeur: 272, hauteur: 170 } },
  { fichier: 'novashine-france', nom: 'Novashine', image: { largeur: 239, hauteur: 170 }, clair: { largeur: 239, hauteur: 170 } },
  { fichier: 'road-clean-6268', nom: 'Road Clean', image: { largeur: 118, hauteur: 170 }, sombre: { largeur: 118, hauteur: 170 } },
  { fichier: 'yf-nettoyage', nom: 'YF Nettoyage', image: { largeur: 326, hauteur: 170 } },
  { fichier: 'cleandrive-prestige-e123', nom: 'Cleandrive Prestige', image: { largeur: 195, hauteur: 170 }, sombre: { largeur: 195, hauteur: 170 } },
  { fichier: 'waxlab', nom: 'WaxLab', image: { largeur: 370, hauteur: 117 }, clair: { largeur: 370, hauteur: 117 } },
  { fichier: 'cb-detailing-1a4e', nom: 'CB Detailing', image: { largeur: 171, hauteur: 170 } },
  { fichier: 'og-clean-915a', nom: 'OG Clean', image: { largeur: 172, hauteur: 170 } },
  { fichier: 'mr-clean-b7d3', nom: 'MR.CLEAN', image: { largeur: 269, hauteur: 170 }, sombre: { largeur: 269, hauteur: 170 } },
  { fichier: 'autopsark-26', nom: 'Autospark', image: { largeur: 171, hauteur: 170 } },
  { fichier: 'cardosinho-detailing-textilecare', nom: 'Cardosinho Detailing & Textile Care', image: { largeur: 167, hauteur: 170 } },
  { fichier: 'ts-detailing-da07', nom: 'TS Detailing', image: { largeur: 351, hauteur: 170 }, sombre: { largeur: 351, hauteur: 170 } },
  { fichier: 'lk-prestige-auto-17da', nom: 'Lk prestige auto', image: { largeur: 196, hauteur: 170 }, sombre: { largeur: 196, hauteur: 170 } },
]

export default async function Laveurs() {
  const t = await getT()
  // Deux fois la même liste (une seule suffit : elle dépasse déjà la largeur de l'écran).
  const groupe = (copie: number) =>
    LOGOS_LAVEURS.map(l => {
      const alt = copie === 0 ? (l.nom ?? t('Logo d’un laveur WashBoard')) : ''
      const src = (suffixe = '') => `/landing/laveurs/${l.fichier}${suffixe}.webp`
      const variante = l.clair ? { suffixe: '-clair', ...l.clair } : l.sombre ? { suffixe: '-sombre', ...l.sombre } : null
      const chargement = copie === 0 ? undefined : 'lazy'
      return (
        <li key={`${copie}-${l.fichier}`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- webp déjà réduits, page pré-calculée */}
          <img className={l.clair ? 'logo-sombre' : l.sombre ? 'logo-clair' : undefined} src={src()} alt={alt} width={l.image.largeur} height={l.image.hauteur} decoding="async" loading={chargement} />
          {variante && (
            // eslint-disable-next-line @next/next/no-img-element -- idem
            <img className={l.clair ? 'logo-clair' : 'logo-sombre'} src={src(variante.suffixe)} alt={alt} width={variante.largeur} height={variante.hauteur} decoding="async" loading={chargement} />
          )}
        </li>
      )
    })
  return (
    <section className="laveurs" aria-labelledby="laveurs-titre">
      <div className="w">
        <div className="laveurs-tete">
          <p className="laveurs-titre" id="laveurs-titre">{t('Ils lavent déjà avec WashBoard')}</p>
          <FlechesLaveurs />
        </div>
        <div className="defile">
          {/* Deux fois la même liste : la piste glisse d'une liste entière puis repart, sans saut. */}
          <div className="defile-piste">
            <ul>{groupe(0)}</ul>
            <ul aria-hidden="true">{groupe(1)}</ul>
          </div>
        </div>
      </div>
    </section>
  )
}
