import { FAQ_ITEMS, FAQ_RUBRIQUES, type FaqItem } from '@/lib/faq'
import FaqRubriques from './FaqRubriques'
import { getT } from '@/lib/i18n/serveur'

function Question({ item, t }: { item: FaqItem; t: (fr: string) => string }) {
  return (
    <details>
      <summary>{t(item.q)}</summary>
      <p>{t(item.a)}</p>
    </details>
  )
}

// Même source que le JSON-LD FAQPage (lib/faq.ts) : le texte lu et le balisage ne divergent pas.
// Une rubrique à la fois : la section garde la même hauteur quel que soit le nombre de questions.
export default async function Faq() {
  const t = await getT()
  const liste = (items: FaqItem[]) => items.map(item => <Question key={item.q} item={item} t={t} />)
  return (
    <section className="section" id="faq">
      <div className="w">
        <p className="sur-titre"><span className="pt" />{t('Questions fréquentes')}</p>
        <h2 className="h2">{t('Ce qu’on nous demande.')}</h2>
        <FaqRubriques rubriques={[
          { id: 'une', titre: t('Les plus posées'), questions: liste(FAQ_ITEMS.filter(i => i.une)) },
          ...FAQ_RUBRIQUES.map(r => ({ id: r.id, titre: t(r.titre), questions: liste(FAQ_ITEMS.filter(i => i.cat === r.id)) })),
        ]} />
      </div>
    </section>
  )
}
