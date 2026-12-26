import { createElement } from 'react'
import { renderToBuffer } from '@react-pdf/renderer'
import type { SupabaseClient } from '@supabase/supabase-js'
import ContratPDF from '@/components/pdf/ContratPDF'
import { logoPourPdf } from '@/lib/logoFacture'
import { lienContrat } from '@/lib/bookingToken'
import { SITE_URL_FALLBACK } from '@/lib/plan'
import { logger } from '@/lib/logger'
import { notifierLaveur } from '@/lib/push'
import { formatPhone } from '@/lib/phone'
import { sendContratArrete, sendContratASigner, sendContratSigne, sendLaveurContrat } from '@/lib/email'
import { arretEnLigne, LIBELLE_RYTHME } from '@/lib/contrats'
import { dateEnLettres, lavagesAVenir, resumePrix, type Contrat, type LaveurContrat } from '@/lib/contratsServeur'

// Contrats : le PDF et les messages. Aucun ne lève : un envoi raté ne défait jamais une signature.

const nomClient = (c: Pick<Contrat, 'nom' | 'entreprise'>) => c.entreprise || c.nom
const jourHeure = (iso: string, fuseau: string) =>
  new Date(iso).toLocaleString('fr-FR', { timeZone: fuseau, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

export async function rendreContratPdf(c: Contrat, fuseau: string): Promise<Buffer> {
  return renderToBuffer(createElement(ContratPDF, {
    papier: c.papier, signature: c.signature, signeNom: c.signe_nom, reference: c.id.slice(0, 8).toUpperCase(),
    signeLe: c.signe_le ? new Date(c.signe_le).toLocaleString('fr-FR', { timeZone: fuseau, day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : null,
    logo: await logoPourPdf(c.papier.vendeur.logoUrl),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  }) as any)
}

export const nomFichierContrat = (c: Pick<Contrat, 'id'>) => `contrat-${c.id.slice(0, 8)}.pdf`

async function emailLaveur(admin: SupabaseClient, laveur: LaveurContrat): Promise<string | null> {
  const { data } = await admin.auth.admin.getUserById(laveur.user_id)
  return data.user?.email ?? null
}

const echec = (quoi: string, id: string) => (e: unknown) => { logger.error(`contrats.envoi.${quoi}_failed`, { contratId: id }, e); return null }

/** Resend rend ses refus au lieu de les lever : sans ça, un e-mail perdu ne laisserait aucune trace. */
const verifierEnvoi = (r: { error?: { message: string } | null }) => { if (r.error) throw new Error(r.error.message) }

/** Envoie le contrat à signer. `false` si l'e-mail n'est pas parti : le laveur doit le savoir. */
export async function envoyerASigner(admin: SupabaseClient, c: Contrat, laveur: LaveurContrat): Promise<boolean> {
  const lien = lienContrat(c.id, SITE_URL_FALLBACK)
  if (!lien || !c.email) return false
  try {
    const r = await sendContratASigner({
      to: c.email, clientName: c.nom, washerName: laveur.name, washerEmail: await emailLaveur(admin, laveur),
      prestation: c.prestation, rythme: LIBELLE_RYTHME[c.rythme], prix: resumePrix(c), lien,
    })
    verifierEnvoi(r)
    return true
  } catch (e) {
    echec('a_signer', c.id)(e)
    return false
  }
}

export async function prevenirSignature(admin: SupabaseClient, c: Contrat, laveur: LaveurContrat, fuseau: string, aPlacer: string[]): Promise<void> {
  const [adresse, piece, lavages] = await Promise.all([
    emailLaveur(admin, laveur).catch(echec('laveur', c.id)),
    rendreContratPdf(c, fuseau).then(contenu => ({ nom: nomFichierContrat(c), contenu })).catch(echec('pdf', c.id)),
    lavagesAVenir(admin, c.id).catch(echec('lavages', c.id)),
  ])
  const lien = lienContrat(c.id, SITE_URL_FALLBACK)
  const commun = { prestation: c.prestation, rythme: LIBELLE_RYTHME[c.rythme], prix: resumePrix(c) }
  await Promise.all([
    c.email && lien ? sendContratSigne({
      ...commun, to: c.email, clientName: c.nom, washerName: laveur.name, washerEmail: adresse, lien, piece, arret: arretEnLigne(c),
      dates: (lavages ?? []).slice(0, 4).map(b => jourHeure(b.scheduled_at, fuseau)),
    }).then(verifierEnvoi).catch(echec('client', c.id)) : null,
    adresse ? sendLaveurContrat({
      ...commun, to: adresse, washerName: laveur.name, clientName: nomClient(c), clientPhone: c.telephone || null, moment: 'signe', aPlacer: aPlacer.map(dateEnLettres),
    }).then(verifierEnvoi).catch(echec('laveur', c.id)) : null,
    notifierLaveur(laveur.id, {
      title: c.genre === 'particulier' ? '✍️ Abonnement signé' : '✍️ Contrat signé', body: `👤 ${nomClient(c)}\n✨ ${c.prestation}\n🔁 ${LIBELLE_RYTHME[c.rythme]} · ${resumePrix(c)}`,
      url: '/dashboard/chiffres/contrats', tag: `contrat-${c.id}`,
    }).catch(echec('push', c.id)),
  ])
}

export async function prevenirRefus(admin: SupabaseClient, c: Contrat, laveur: LaveurContrat): Promise<void> {
  const adresse = await emailLaveur(admin, laveur).catch(echec('laveur', c.id))
  await Promise.all([
    adresse ? sendLaveurContrat({
      to: adresse, washerName: laveur.name, clientName: nomClient(c), clientPhone: c.telephone || null, moment: 'refuse',
      prestation: c.prestation, rythme: LIBELLE_RYTHME[c.rythme], prix: resumePrix(c), aPlacer: [],
    }).then(verifierEnvoi).catch(echec('laveur', c.id)) : null,
    notifierLaveur(laveur.id, { title: 'Contrat refusé', body: `👤 ${nomClient(c)}\n${c.prestation}`, url: '/dashboard/chiffres/contrats', tag: `contrat-${c.id}` }).catch(echec('push', c.id)),
  ])
}

export async function prevenirArret(admin: SupabaseClient, c: Contrat, laveur: LaveurContrat, fuseau: string, par: 'client' | 'laveur', gardes: { scheduled_at: string }[]): Promise<void> {
  const adresse = await emailLaveur(admin, laveur).catch(echec('laveur', c.id))
  await Promise.all([
    // Un contrat signé ailleurs n'a jamais été envoyé par WashBoard : c'est au laveur de prévenir son client.
    c.email && !c.papier?.importe ? sendContratArrete({
      to: c.email, clientName: c.nom, washerName: laveur.name, washerEmail: adresse, prestation: c.prestation, par, gardes: gardes.map(b => jourHeure(b.scheduled_at, fuseau)),
    }).then(verifierEnvoi).catch(echec('client', c.id)) : null,
    ...(par === 'client' ? [
      adresse ? sendLaveurContrat({
        to: adresse, washerName: laveur.name, clientName: nomClient(c), clientPhone: c.telephone || null, moment: 'arrete',
        prestation: c.prestation, rythme: LIBELLE_RYTHME[c.rythme], prix: resumePrix(c), aPlacer: [],
      }).then(verifierEnvoi).catch(echec('laveur', c.id)) : null,
      notifierLaveur(laveur.id, {
        title: c.genre === 'particulier' ? '❌ Abonnement arrêté' : '❌ Contrat arrêté', body: `👤 ${nomClient(c)}${c.telephone ? ` · ${formatPhone(c.telephone)}` : ''}\nSes prochains lavages sont retirés de votre agenda.`,
        url: '/dashboard/chiffres/contrats', tag: `contrat-${c.id}`,
      }).catch(echec('push', c.id)),
    ] : []),
  ])
}

/** Un lavage du contrat a bougé : le laveur est prévenu sur son téléphone. */
export async function prevenirLavage(c: Contrat, laveur: LaveurContrat, fuseau: string, quoi: 'saute' | 'deplace', avant: string, apres?: string): Promise<void> {
  await notifierLaveur(laveur.id, {
    title: quoi === 'saute' ? '❌ Lavage sauté' : '📅 Lavage déplacé',
    body: quoi === 'saute'
      ? `👤 ${nomClient(c)}\nPas de lavage le ${jourHeure(avant, fuseau)}. L’abonnement continue.`
      : `👤 ${nomClient(c)}\nLe ${jourHeure(avant, fuseau)} passe au ${jourHeure(apres ?? avant, fuseau)}.`,
    url: '/dashboard/calendrier', tag: `contrat-lavage-${c.id}`,
  }).catch(echec('push', c.id))
}
