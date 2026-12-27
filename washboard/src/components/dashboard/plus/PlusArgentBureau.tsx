'use client'

import Link from 'next/link'
import type { ReglagesListeProps } from '@/components/dashboard/ListeReglagesV2'
import { useSupportBadges } from '@/components/dashboard/SupportBadgesContext'
import { CartePlus, GrilleCartes, LigneCarte, BoutonLien, Etiquette, EcranOngletPlus } from '@/components/dashboard/plus/CartePlus'
import { libelleRemise, promotionActive, type Promotion } from '@/lib/promotion'
import { libelleRecompense } from '@/lib/fidelite'
import type { ReglagesFidelite } from '@/lib/fideliteSchema'
import { useLocale, useT } from '@/components/i18n/I18nProvider'
import { corps, corpsFort } from '@/components/dashboard/typographieV2'

// Onglet « Mon argent » de Plus sur ordinateur (étape 2 de la piste H, 2026-12-27). Lecture seule :
// chaque carte résume le réglage et renvoie vers son écran détaillé pour le modifier.
// `promotions === undefined` : lecture échouée, la carte le dit au lieu d'afficher « aucune ».

type PromoResume = Pick<Promotion, 'id' | 'nom' | 'type_remise' | 'valeur' | 'debut' | 'fin'>

type Props = {
  liste: ReglagesListeProps
  acompte: { type: 'pourcentage' | 'montant'; valeur: number } | null
  fidelite: Pick<ReglagesFidelite, 'tampons' | 'recompense' | 'valeur' | 'offre_options' | 'offre_deplacement'> | null
  promotions?: PromoResume[]
  creneaux: { type: 'fixed' | 'percent'; valeur: number } | null
}

export default function PlusArgentBureau({ liste, acompte, fidelite, promotions, creneaux }: Props) {
  const t = useT()
  const loc = useLocale()
  const { devisATraiter } = useSupportBadges()
  const date = (iso: string) => new Date(iso).toLocaleDateString(loc, { day: 'numeric', month: 'short' })
  const maintenant = new Date()
  const aVenir = promotions?.filter(p => new Date(p.fin) >= maintenant) ?? []
  const enCours = promotions ? promotionActive(promotions, maintenant) : null

  return (
    <EcranOngletPlus liste={liste} selection="argent">
      <GrilleCartes>
        <CartePlus
          id="documents"
          titre={t('Devis et factures')}
          sousTitre={t('Créez un devis, transformez-le en facture en un clic.')}
          etiquette={devisATraiter ? <Etiquette ton="ambre">{devisATraiter > 1 ? t('{n} demandes', { n: devisATraiter }) : t('1 demande')}</Etiquette> : undefined}
        >
          <p className={`text-[13.5px] ${corps}`}>
            {devisATraiter
              ? t('Des clients vous ont demandé un devis depuis votre page.')
              : t('Vos devis et factures sont rangés au même endroit, prêts à envoyer.')}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <BoutonLien href="/dashboard/chiffres/documents?nouveau=1" principal>{t('Nouveau devis')}</BoutonLien>
            <BoutonLien href="/dashboard/chiffres/documents">{t('Voir tous mes documents')}</BoutonLien>
          </div>
        </CartePlus>

        <CartePlus demi
          id="acompte"
          titre={t('Acompte')}
          sousTitre={t('Faites payer une partie à la réservation pour éviter les lapins.')}
          action={{ href: '/dashboard/parametres/acompte', label: t('Modifier') }}
          etiquette={acompte ? <Etiquette ton="vert">{t('Activé')}</Etiquette> : <Etiquette ton="gris">{t('Désactivé')}</Etiquette>}
        >
          {acompte ? (
            <LigneCarte
              label={t('Montant demandé')}
              valeur={t('Payé par le client après sa réservation')}
              droite={<span className={`shrink-0 text-[15px] ${corpsFort}`}>{acompte.type === 'pourcentage' ? `${acompte.valeur} %` : `${acompte.valeur} €`}</span>}
            />
          ) : (
            <p className={`text-[13.5px] ${corps}`}>{t('Vos clients réservent sans rien payer à l’avance.')}</p>
          )}
        </CartePlus>

        <CartePlus demi
          id="promos"
          titre={t('Promotions')}
          sousTitre={t('Une remise pendant une période, annoncée sur votre page.')}
          action={{ href: '/dashboard/parametres/promotions', label: t('Modifier') }}
          etiquette={enCours ? <Etiquette ton="vert">{t('En cours')}</Etiquette> : undefined}
        >
          {promotions === undefined ? (
            <p className={`text-[13px] ${corps} text-[color:var(--v2-color-gris)]`}>{t('Impossible de lire vos promotions pour le moment.')}</p>
          ) : aVenir.length === 0 ? (
            <p className={`text-[13.5px] ${corps}`}>{t('Aucune promotion en cours ni prévue.')}</p>
          ) : (
            <div>
              {aVenir.slice(0, 3).map(p => (
                <LigneCarte
                  key={p.id}
                  label={p.nom}
                  valeur={t('Du {debut} au {fin}', { debut: date(p.debut), fin: date(p.fin) })}
                  droite={<span className={`shrink-0 text-[14px] ${corpsFort}`}>{libelleRemise(p)}</span>}
                />
              ))}
            </div>
          )}
          <Link href="/dashboard/parametres/promotions" className={`mt-3 inline-block text-[13.5px] ${corpsFort} text-[color:var(--v2-color-accent)]`}>{t('+ Créer une promotion')}</Link>
        </CartePlus>

        <CartePlus demi
          id="fidelite"
          titre={t('Fidélité')}
          sousTitre={t('Récompensez les clients qui reviennent.')}
          action={{ href: '/dashboard/parametres/fidelite', label: t('Modifier') }}
          etiquette={fidelite ? <Etiquette ton="vert">{t('Activée')}</Etiquette> : <Etiquette ton="gris">{t('Désactivée')}</Etiquette>}
        >
          {fidelite ? (
            <LigneCarte
              label={t('Carte de fidélité')}
              valeur={t('Après {n} lavages : {recompense}', { n: fidelite.tampons, recompense: libelleRecompense(fidelite, t) })}
            />
          ) : (
            <p className={`text-[13.5px] ${corps}`}>{t('Des tampons à chaque lavage, puis une récompense automatique.')}</p>
          )}
        </CartePlus>

        <CartePlus demi
          id="creneaux"
          titre={t('Créneaux intelligents')}
          sousTitre={t('Une remise quand un client réserve près d’un rendez-vous déjà prévu.')}
          action={{ href: '/dashboard/parametres/remises', label: t('Modifier') }}
          etiquette={creneaux ? <Etiquette ton="vert">{t('Activés')}</Etiquette> : <Etiquette ton="gris">{t('Désactivés')}</Etiquette>}
        >
          {creneaux ? (
            <LigneCarte
              label={t('Remise proposée')}
              droite={<span className={`shrink-0 text-[15px] ${corpsFort}`}>{creneaux.type === 'percent' ? `−${creneaux.valeur} %` : `−${creneaux.valeur} €`}</span>}
            />
          ) : (
            <p className={`text-[13.5px] ${corps}`}>{t('Moins de route entre deux lavages, une petite remise pour le client.')}</p>
          )}
        </CartePlus>
      </GrilleCartes>
    </EcranOngletPlus>
  )
}
