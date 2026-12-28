import { renderOgImage, OG_SIZE, OG_CONTENT_TYPE } from '@/lib/ogImage'

export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const alt = 'Le logiciel de lavage auto pour l’outre-mer — WashBoard'

export default function Image() {
  return renderOgImage({
    title: 'Le logiciel de lavage auto pour l’outre-mer',
    eyebrow: 'Antilles, Guyane, océan Indien, Pacifique',
    footer: 'À ton heure, avec tes adresses et ton numéro',
    screenshot: { src: '/landing/reservation-clair.webp', frame: 'card' },
  })
}
