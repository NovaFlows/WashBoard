import { notFound } from 'next/navigation'
import { ARTICLES, getArticle, THEME_LABEL } from '@/lib/blog'
import { renderOgImage, OG_SIZE, OG_CONTENT_TYPE } from '@/lib/ogImage'

// Image de partage de chaque article, à l'adresse /blog/<slug>/opengraph-image.
// Seuls les slugs de ARTICLES existent : les autres répondent 404.
export const dynamicParams = false

export function generateStaticParams() {
  return ARTICLES.map(a => ({ slug: a.slug }))
}

export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const article = getArticle(slug)
  if (!article) notFound()
  return renderOgImage({ title: article.title, eyebrow: THEME_LABEL[article.theme] })
}
