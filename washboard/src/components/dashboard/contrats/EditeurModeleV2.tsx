'use client'

import { useState } from 'react'
import { ArrowDown, ArrowUp, ChevronRight, Eye } from 'lucide-react'
import { CHAMP, ETIQUETTE, Feuille, PRESSION, corps, corpsFort } from '@/components/dashboard/FeuilleV2'
import { Constat, Interrupteur } from '@/components/dashboard/PrestationsUiV2'
import { useGrandEcran } from '@/hooks/useGrandEcran'
import { useT } from '@/components/i18n/I18nProvider'
import PapierContrat from '@/components/contrats/PapierContrat'
import ZoneSignature from '@/components/contrats/ZoneSignature'
import {
  LIBELLE_RYTHME, REMISE_MAX, RYTHMES, TEXTE_ARTICLE_MAX, TITRE_ARTICLE_MAX, TITRE_MODELE, composerPapier, estArticleAuto, manqueAuModele,
  type Article, type GenreContrat, type ModeleContrat, type Papier, type Rythme,
} from '@/lib/contrats'
import { appelContrats, type EtatModele } from '@/lib/contratsApi'
import { CLAIR, EnTete, GRIS, NOIR, SURFACE } from './communs'

/** Contrat d'exemple, pour voir la feuille pendant qu'on la compose. Prix d'exemple : 80 €. */
function papierExemple(genre: GenreContrat, modele: ModeleContrat, vendeur: Papier['vendeur']): Papier {
  const adresse = '12 rue des Lilas, 75000 Paris'
  if (genre === 'entreprise') return composerPapier(modele, {
    genre, prestation: '3 × Lavage extérieur à 35 € l’unité', adresse, rythme: 'semaine', prix: 105, forfait: false, premier: 'lundi 4 janvier', fin: 'samedi 3 juillet',
  }, vendeur, { nom: 'Camille Durand', entreprise: 'Garage du Parc', adresse })
  const rythme = modele.rythmes.mois.actif ? 'mois' : RYTHMES.find(r => modele.rythmes[r].actif) ?? 'mois'
  return composerPapier(modele, {
    genre, prestation: 'Lavage complet', adresse, rythme, prix: 80 - 0.8 * modele.rythmes[rythme].remise, prixPlein: 80, forfait: false, premier: 'samedi 23 janvier', fin: null,
  }, vendeur, { nom: 'Camille Durand', entreprise: null, adresse })
}

/** Le laveur choisit ce qui apparaît dans son contrat, dans quel ordre, et avec quels mots. Chaque geste s'enregistre tout de suite. */
export default function EditeurModeleV2({ genre, etat, vendeur, onRetour, onEnregistre }: {
  genre: GenreContrat; etat: EtatModele; vendeur: Papier['vendeur']; onRetour: () => void; onEnregistre: (e: EtatModele) => void
}) {
  const t = useT()
  const grand = useGrandEcran()
  const [feuille, setFeuille] = useState<'rythmes' | 'signature' | 'apercu' | Article | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const { modele, propose } = etat
  const particulier = genre === 'particulier'
  const manque = manqueAuModele(genre, modele)
  const papier = papierExemple(genre, modele, vendeur)

  async function enregistrer(suivant: Partial<EtatModele>): Promise<boolean> {
    if (enCours) return false
    const cible = { ...etat, ...suivant }
    // Un modèle devenu incomplet n'est plus proposé : aucun client ne doit signer une page à trous.
    if (cible.propose && !suivant.propose && manqueAuModele(genre, cible.modele)) cible.propose = false
    setEnCours(true)
    setErreur(null)
    onEnregistre(cible)
    try {
      const r = await appelContrats<EtatModele>('', 'PUT', { genre, ...cible })
      onEnregistre({ modele: r.modele, propose: r.propose })
      return true
    } catch (e) {
      onEnregistre(etat)
      setErreur((e as Error).message)
      return false
    } finally {
      setEnCours(false)
    }
  }
  const changer = (articles: Article[]) => enregistrer({ modele: { ...modele, articles } })
  function deplacer(i: number, pas: -1 | 1) {
    const articles = [...modele.articles]
    ;[articles[i], articles[i + pas]] = [articles[i + pas], articles[i]]
    void changer(articles)
  }
  function basculer(a: Article) {
    // Une partie vide s'écrit d'abord : allumée telle quelle, elle bloquerait le modèle.
    if (!a.actif && !a.texte) setFeuille(a)
    else void changer(modele.articles.map(x => (x.id === a.id ? { ...x, actif: !x.actif } : x)))
  }
  const fermer = () => { setFeuille(null); setErreur(null) }

  const actifs = RYTHMES.filter(r => modele.rythmes[r].actif)
  const rythmesProposes = actifs.length === 0 ? t('Aucun rythme proposé') : actifs.map(r => t(LIBELLE_RYTHME[r])).join(', ')
  const detail = (a: Article) => {
    if (a.id === 'prestation') return particulier ? t('Celle que le client a réservée') : t('Celles que vous choisissez')
    if (a.id === 'prix' && particulier && actifs.length > 0) return actifs.map(r => `${t(LIBELLE_RYTHME[r])} −${modele.rythmes[r].remise} %`.replace(' −0 %', '')).join(', ')
    if (estArticleAuto(a.id)) return particulier ? rythmesProposes : t('Vous le choisissez dans chaque contrat')
    if (!a.actif) return t('N’apparaît pas')
    return a.texte || t('À écrire')
  }

  const blocs = <>
    {particulier && <div className={`${SURFACE} mb-3 flex items-center gap-3 py-2 pl-3.5 pr-2.5`}>
      <span className="min-w-0 flex-1">
        <span className={`block text-[15px] ${corpsFort}`}>{t('Proposer après une réservation')}</span>
        <span className={`block text-[12.5px] ${corps} ${GRIS}`}>{manque ? t(manque) : t('Et après un devis accepté')}</span>
      </span>
      <Interrupteur actif={propose} enCours={enCours} verrouille={!!manque && !propose} libelle={t('Proposer après une réservation')} onClick={() => void enregistrer({ propose: !propose })} />
    </div>}
    {!particulier && manque && <div className="mb-3"><Constat ton="ambre">{t(manque)}</Constat></div>}
    {erreur && !feuille && <div className="mb-3"><Constat ton="rouge" role="alert">{t(erreur)}</Constat></div>}
    <div className={SURFACE}><ul className="divide-y divide-[color:var(--v2-filet)]">
      {modele.articles.map((a, i) => {
        const auto = estArticleAuto(a.id)
        const nom = auto ? t(a.titre) : a.titre
        const texte = <>
          <span className={`block truncate text-[15px] ${corpsFort} ${a.actif ? '' : GRIS}`}>{nom}</span>
          <span className={`block truncate text-[12.5px] ${corps} ${GRIS}`}>{detail(a)}</span>
        </>
        const fleches = [[-1, ArrowUp, t('Monter : {titre}', { titre: nom }), i === 0], [1, ArrowDown, t('Descendre : {titre}', { titre: nom }), i === modele.articles.length - 1]] as const
        return <li key={a.id} className="flex min-h-[60px] items-center gap-1 py-1.5 pl-1 pr-2">
          <span className="flex shrink-0 flex-col">{fleches.map(([pas, Icone, libelle, bout]) =>
            <button key={pas} type="button" disabled={bout || enCours} aria-label={libelle} onClick={() => deplacer(i, pas)}
              className={`flex h-[26px] w-10 items-center justify-center disabled:opacity-25 ${GRIS}`}><Icone size={15} aria-hidden /></button>)}</span>
          {!auto || (particulier && a.id !== 'prestation')
            ? <button type="button" onClick={() => setFeuille(auto ? 'rythmes' : a)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left">
              <span className="min-w-0 flex-1">{texte}</span><ChevronRight size={17} aria-hidden className={`shrink-0 ${GRIS}`} /></button>
            : <span className="min-w-0 flex-1">{texte}</span>}
          {!auto && <Interrupteur actif={a.actif} enCours={enCours} libelle={nom} onClick={() => basculer(a)} />}
        </li>
      })}
      <li><button type="button" onClick={() => setFeuille('signature')} className="flex min-h-[60px] w-full items-center gap-2 px-3.5 py-1.5 text-left">
        <span className="min-w-0 flex-1">
          <span className={`block text-[15px] ${corpsFort}`}>{t('Votre signature')}</span>
          <span className={`block text-[12.5px] ${corps} ${GRIS}`}>{modele.signature ? t('Posée sur chaque contrat') : t('À ajouter, une seule fois')}</span>
        </span>
        {!modele.signature && <span className="h-[7px] w-[7px] rounded-full" style={{ background: 'var(--v2-color-ambre)' }} aria-hidden />}
        <ChevronRight size={17} aria-hidden className={GRIS} />
      </button></li>
    </ul></div>
    <p className={`mt-2.5 px-0.5 text-[12.5px] leading-relaxed ${corps} ${GRIS}`}>
      {vendeur.siret && vendeur.adresse ? t('Logo, nom et coordonnées viennent de votre profil.') : t('Ajoutez votre adresse et votre SIRET dans « Mon profil » : ils apparaîtront en haut du contrat.')}
      {particulier && ` ${t('Le délai légal de 14 jours pour changer d’avis est ajouté automatiquement.')}`}
    </p>
  </>

  return <div className={`${grand ? 'max-w-6xl' : 'max-w-3xl'} mx-auto -mx-3 sm:-mx-4 -mt-6 px-3 sm:px-4 pt-3 pb-6 bg-[color:var(--v2-color-fond)] text-[color:var(--v2-color-encre)] [font-family:var(--font-archivo)]`}>
    <EnTete titre={t(TITRE_MODELE[genre])} sousTitre={t('Choisissez ce qui apparaît dans le contrat')} retour={onRetour} />
    {grand
      ? <div className="mt-2 grid grid-cols-[minmax(340px,400px)_minmax(0,1fr)] items-start gap-8">
        <div>{blocs}</div>
        <div className="rounded-[var(--v2-radius-surface)] bg-[color:var(--v2-filet)] p-6"><div className="mx-auto max-w-[560px] shadow-[0_10px_34px_rgba(0,0,0,.16)]"><PapierContrat papier={papier} /></div></div>
      </div>
      : <div className="mt-2">{blocs}<button type="button" onClick={() => setFeuille('apercu')} className={`${CLAIR} mt-3 w-full`} style={PRESSION}><Eye size={17} aria-hidden />{t('Voir le contrat')}</button></div>}

    {feuille === 'apercu' && <Feuille titre={t('Aperçu')} sousTitre={t('Avec un client d’exemple')} onClose={fermer}>
      <div className="-mx-2 border border-[color:var(--v2-filet)]"><PapierContrat papier={papier} /></div>
    </Feuille>}
    {feuille === 'rythmes' && <FeuilleRythmes initiaux={modele.rythmes} enCours={enCours} erreur={erreur} onClose={fermer}
      onOk={async rythmes => { if (await enregistrer({ modele: { ...modele, rythmes } })) fermer() }} />}
    {feuille === 'signature' && <FeuilleSignature initiale={modele.signature} enCours={enCours} erreur={erreur} onClose={fermer}
      onOk={async signature => { if (await enregistrer({ modele: { ...modele, signature } })) fermer() }} />}
    {feuille && typeof feuille === 'object' && <FeuilleArticle article={feuille} enCours={enCours} erreur={erreur} onClose={fermer}
      onOk={async a => { if (await changer(modele.articles.map(x => (x.id === a.id ? a : x)))) fermer() }} />}
  </div>
}

type PropsFeuille<T> = { enCours: boolean; erreur: string | null; onClose: () => void; onOk: (v: T) => void }

function Pied({ enCours, erreur, inactif = false, onClick }: { enCours: boolean; erreur: string | null; inactif?: boolean; onClick: () => void }) {
  const t = useT()
  return <>
    {erreur && <div className="mb-2.5"><Constat ton="rouge" role="alert">{t(erreur)}</Constat></div>}
    <button type="button" disabled={enCours || inactif} onClick={onClick} className={`${NOIR} w-full`} style={PRESSION}>{enCours ? t('Enregistrement…') : t('Enregistrer')}</button>
  </>
}

function FeuilleArticle({ article, enCours, erreur, onClose, onOk }: PropsFeuille<Article> & { article: Article }) {
  const t = useT()
  const [intitule, setIntitule] = useState(article.titre)
  const [texte, setTexte] = useState(article.texte)
  return <Feuille titre={article.titre} sousTitre={t('Ce texte apparaît tel quel dans le contrat')} onClose={onClose}
    pied={<Pied enCours={enCours} erreur={erreur} inactif={!texte.trim()} onClick={() => onOk({ ...article, titre: intitule, texte, actif: true })} />}>
    <label className={ETIQUETTE} htmlFor="article-titre">{t('Titre')}</label>
    <input id="article-titre" className={CHAMP} value={intitule} maxLength={TITRE_ARTICLE_MAX} onChange={e => setIntitule(e.target.value)} />
    <label className={`${ETIQUETTE} mt-4`} htmlFor="article-texte">{t('Texte')}</label>
    <textarea id="article-texte" className={`${CHAMP} h-auto! min-h-[150px] py-2.5 leading-relaxed`} value={texte} maxLength={TEXTE_ARTICLE_MAX} onChange={e => setTexte(e.target.value)} />
  </Feuille>
}

function FeuilleRythmes({ initiaux, enCours, erreur, onClose, onOk }: PropsFeuille<ModeleContrat['rythmes']> & { initiaux: ModeleContrat['rythmes'] }) {
  const t = useT()
  const [r, setR] = useState(initiaux)
  const maj = (cle: Rythme, champs: Partial<{ actif: boolean; remise: number }>) => setR(x => ({ ...x, [cle]: { ...x[cle], ...champs } }))
  return <Feuille titre={t('Rythme et prix')} sousTitre={t('La réduction s’applique à la prestation que le client a réservée')} onClose={onClose}
    pied={<Pied enCours={enCours} erreur={erreur} onClick={() => onOk(r)} />}>
    <div className={SURFACE}><ul className="divide-y divide-[color:var(--v2-filet)] pl-3.5 pr-2">{RYTHMES.map(cle => {
      const nom = t(LIBELLE_RYTHME[cle])
      return <li key={cle} className="flex min-h-[62px] items-center gap-2">
        <span className={`min-w-0 flex-1 text-[15px] ${corpsFort} ${r[cle].actif ? '' : GRIS}`}>{nom}</span>
        {r[cle].actif && <span className="relative w-[84px] shrink-0">
          <span className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 ${GRIS}`} aria-hidden>−</span>
          <input type="text" inputMode="numeric" aria-label={t('Réduction en pourcentage : {rythme}', { rythme: nom })} value={r[cle].remise || ''} placeholder="0"
            onChange={e => maj(cle, { remise: Math.min(REMISE_MAX, Number(e.target.value.replace(/\D/g, '')) || 0) })} className={`${CHAMP} pr-8 text-right`} />
          <span className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 ${GRIS}`} aria-hidden>%</span>
        </span>}
        <Interrupteur actif={r[cle].actif} enCours={false} libelle={nom} onClick={() => maj(cle, { actif: !r[cle].actif })} />
      </li>
    })}</ul></div>
    <p className={`mt-3 text-[13px] leading-relaxed ${corps} ${GRIS}`}>{t('Exemple : avec 10 % sur un lavage à 80 €, le client paie 72 € à chaque passage. Les frais de déplacement ne changent pas.')}</p>
  </Feuille>
}

function FeuilleSignature({ initiale, enCours, erreur, onClose, onOk }: PropsFeuille<string> & { initiale: string | null }) {
  const t = useT()
  const [signature, setSignature] = useState(initiale)
  return <Feuille titre={t('Votre signature')} sousTitre={t('Elle se pose toute seule sur les contrats de ce modèle')} onClose={onClose}
    pied={<Pied enCours={enCours} erreur={erreur} inactif={!signature} onClick={() => signature && onOk(signature)} />}>
    <ZoneSignature initiale={initiale} onChange={setSignature} libelle={t('Signez avec le doigt ou la souris')} />
  </Feuille>
}
