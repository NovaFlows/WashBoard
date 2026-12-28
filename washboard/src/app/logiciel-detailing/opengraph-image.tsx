import { renderOgImage, OG_SIZE, OG_CONTENT_TYPE } from '@/lib/ogImage'

export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const alt = 'Le logiciel de gestion pour le detailing auto — WashBoard'

export default function Image() {
  return renderOgImage({
    title: 'Le logiciel de gestion pour le detailing auto',
    eyebrow: 'Detailing & esthétique auto',
    footer: 'Devis sur photos, acompte, agenda, factures',
    screenshot: { src: '/landing/calendrier-clair.webp', frame: 'browser' },
  })
}
