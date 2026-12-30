'use client'

import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { useT } from '@/components/i18n/I18nProvider'
import { BarreActions, BOUTON_SECONDAIRE, BoutonPrincipal, CadreEntree, Erreur, GaucheAccueil, TitreEntree } from '@/components/entree/Entree'
import { NOM_SERVICE, type ServiceIA } from '@/lib/ia/services'

type Props = { refus: 'invalide' | 'support' | 'ferme' | 'offre' } | { refus?: undefined; service: ServiceIA; entreprise: string; /** L'adresse du lavage est transmise aussi (`terrainOuvert`). */ adresse: boolean; demande: Record<string, string> }

const REFUS = {
  invalide: 'Cette demande n’est plus valable. Recommencez depuis votre assistant.',
  support: 'Seul le laveur peut relier un assistant.',
  ferme: 'Cette fonction n’est pas encore ouverte sur votre compte.',
  offre: 'Cette fonction commence à l’offre Starter.',
}

function Point({ oui, children }: { oui: boolean; children: React.ReactNode }) {
  const Icone = oui ? Check : X
  return (
    <li className="flex items-start gap-2.5 text-[15px] leading-snug">
      <Icone size={18} strokeWidth={2.2} aria-hidden className="mt-px shrink-0" style={{ color: oui ? 'var(--v2-color-accent)' : 'var(--v2-color-gris)' }} />
      <span>{children}</span>
    </li>
  )
}

export default function AutoriserAssistant(props: Props) {
  const t = useT()
  const [peutModifier, setPeutModifier] = useState(true)
  const [envoi, setEnvoi] = useState<'oui' | 'non' | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  if (props.refus) {
    return (
      <CadreEntree gauche={<GaucheAccueil />} retour={{ href: '/dashboard' }}>
        <TitreEntree titre={t('Connexion impossible')} sousTitre={t(REFUS[props.refus])} />
      </CadreEntree>
    )
  }
  const { service, entreprise, adresse, demande } = props
  const nom = NOM_SERVICE[service]

  async function repondre(accepte: boolean) {
    if (envoi) return
    setEnvoi(accepte ? 'oui' : 'non')
    setErreur(null)
    try {
      const r = await fetch('/api/ia/connexions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ demande, accepte, peutModifier }) })
      const j = await r.json().catch(() => ({}))
      if (r.ok && typeof j.vers === 'string') { window.location.assign(j.vers); return }
      setErreur(j.error ?? 'Une erreur est survenue. Réessayez.')
    } catch {
      setErreur('Pas de connexion. Réessayez.')
    }
    setEnvoi(null)
  }

  return (
    <CadreEntree gauche={<GaucheAccueil />} retour={null}>
      <div className="flex flex-col gap-5">
        <TitreEntree titre={t('Relier {nom} à WashBoard', { nom })} sousTitre={t('Compte : {entreprise}', { entreprise })} />
        <ul className="flex flex-col gap-3 rounded-[var(--v2-radius-surface)] border border-[color:var(--v2-filet)] bg-[color:var(--v2-color-surface)] p-4">
          <Point oui>{t(adresse ? 'Lire votre planning avec l’adresse des lavages, vos prestations, vos contrats et vos chiffres' : 'Lire votre planning, vos prestations et vos chiffres')}</Point>
          <Point oui={peutModifier}>{t('Gérer vos rendez-vous, et modifier votre page, vos prestations, vos horaires, vos promotions et vos réglages')}</Point>
          <Point oui={false}>{t(adresse ? 'Voir le nom de famille, le téléphone ou l’e-mail de vos clients' : 'Voir le nom de famille, le téléphone, l’e-mail ou l’adresse de vos clients')}</Point>
          <Point oui={false}>{t('Facturer, toucher à votre abonnement, à votre mot de passe ou au compte qui reçoit vos acomptes')}</Point>
        </ul>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
          <input type="checkbox" checked={peutModifier} onChange={e => setPeutModifier(e.target.checked)} className="h-5 w-5 shrink-0 accent-[color:var(--v2-color-accent)]" />
          {t('Autoriser aussi les modifications')}
        </label>
        <p className="text-[13px] leading-snug text-[color:var(--v2-color-gris)]">
          {t(adresse ? 'Les réponses, avec le prénom de vos clients et l’adresse des lavages, passent par {nom} selon ses propres règles. Vous pouvez couper l’accès quand vous voulez dans Plus.' : 'Les réponses, avec le prénom de vos clients, passent par {nom} selon ses propres règles. Vous pouvez couper l’accès quand vous voulez dans Plus.', { nom })}
        </p>
        {erreur && <Erreur texte={erreur} />}
        <BarreActions>
          <BoutonPrincipal type="button" onClick={() => repondre(true)} disabled={!!envoi} chargement={envoi === 'oui'} libelleChargement="Connexion…">{t('Autoriser')}</BoutonPrincipal>
          <button type="button" onClick={() => repondre(false)} disabled={!!envoi} className={BOUTON_SECONDAIRE}>{t('Refuser')}</button>
        </BarreActions>
      </div>
    </CadreEntree>
  )
}
