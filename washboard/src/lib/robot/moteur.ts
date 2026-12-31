import type Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import { NextRequest } from 'next/server'
import { GET as lireDisponibilites } from '@/app/api/booking-availability/route'
import { capaciteEquipe } from '@/lib/capaciteEquipe'
import { ajouterJours, aujourdhuiParis } from '@/lib/chiffresPeriode'
import { centreRestreint, centresDe, identifiantsCentresValides, lieuxPossibles } from '@/lib/centreAuto'
import { getMapsApiKey } from '@/lib/googleMaps'
import { heuresDebutValides } from '@/lib/heuresPrestation'
import { plagesPourLieu } from '@/lib/horairesCentre'
import { sansAccents, type LaveurIA } from '@/lib/ia/socle'
import { coutReponse } from '@/lib/ia/usage'
import { SITE_URL_FALLBACK } from '@/lib/plan'
import { dureeRdv, type RdvDuree } from '@/lib/pricing'
import type { DayUnavailability } from '@/lib/slots'
import { verdictZone } from '@/lib/zone'
import type { ZoneConfig } from '@/types'
import { heuresLibres } from './creneaux'
import { lireDemandeRobot, type DemandeRobot } from './demande'
import { dureePour, trouverPrestation, type FicheRobot } from './fiche'
import { lieuxPossiblesDuClient, type LaveurSitue } from './lieu'
import { MAX_QUESTION, DECLIC_REPRISE, MODELE_ROBOT, consigneDeclic, consigneHorsZone, consigneReprises, consignesRobot, deNom, enAttente, messagesRobot, nettoyerReponse, nombresEnPrix, prixInventes, type DevisRobot, type Reprise, type TourRobot } from './regles'

// Le robot qui répond au client. Il ne sait pas d'où vient le message : l'essai s'en sert aujourd'hui, WhatsApp s'y branchera tel quel.

const MAX_ETAPES = 6
const TEMPS_MAX_MS = 40_000
const MAX_JOURS = 14
/** Le client doit savoir qu'il parle à une machine. Le mot se ressemble dans presque toutes les langues ; sinon, une relecture pour rien. */
const PRESENTE = /assist|asist|robot|مساعد|асист|ассист|助/i
const DATE = { type: 'string', description: 'Date AAAA-MM-JJ' }

const OUTILS: Anthropic.Tool[] = [
  { name: 'voir_creneaux', description: 'Heures de début encore libres pour une prestation, entre deux dates (14 jours au plus). À appeler avant de parler de disponibilité.',
    input_schema: { type: 'object', additionalProperties: false, required: ['prestation', 'du', 'au'], properties: {
      prestation: { type: 'string', description: 'Nom exact lu dans la fiche' }, type_vehicule: { type: 'string', description: 'Nom exact du type lu dans la fiche, si le client l’a donné' },
      centre: { type: 'string', description: 'Nom ou adresse du centre, seulement si le client veut venir au centre' }, du: DATE, au: DATE } } },
  { name: 'verifier_adresse', description: 'Dit si le laveur se déplace à cette adresse ou dans cette ville.',
    input_schema: { type: 'object', additionalProperties: false, required: ['adresse'], properties: { adresse: { type: 'string', description: 'Adresse ou ville telle que le client l’a écrite, avec le code postal seulement s’il l’a donné : la ville seule suffit' } } } },
  { name: 'transmettre_au_laveur', description: 'Prévient le laveur qu’un client attend une réponse de sa part. Une seule fois par question.',
    input_schema: { type: 'object', additionalProperties: false, required: ['question'], properties: {
      question: { type: 'string', description: `La demande du client, en français, en une phrase courte et complète, compréhensible sans la conversation : reprends ce qu’il a écrit d’utile plus haut (ville, véhicule, prestation, jour), et n’ajoute rien qu’il n’a pas écrit (${MAX_QUESTION} signes au plus)` },
      complete_la_precedente: { type: 'boolean', description: 'true si le client précise la dernière demande déjà transmise : écris alors la demande entière, elle remplace l’ancienne' } } } },
]

const outilDevis = (objets: readonly string[]): Anthropic.Tool => ({
  name: 'demander_un_devis', description: 'Enregistre une demande de devis chez le laveur, ou complète celle de cette conversation. Les photos envoyées par le client la rejoignent seules.',
  input_schema: { type: 'object', additionalProperties: false, required: ['categorie', 'besoin', 'nom', 'lieu'], properties: {
    categorie: { type: 'string', enum: [...objets], description: 'Ce qu’il faut nettoyer ; « Autre » si rien ne correspond' },
    besoin: { type: 'string', description: 'La demande entière, en français, en une à quatre phrases : quoi, modèle ou taille, matière, état, taches, nombre, jour souhaité, entreprise. Seulement ce que le client a écrit, sans parler des photos : le laveur les voit.' },
    nom: { type: 'string', description: 'Prénom ou nom, tel que le client l’a écrit, en lettres latines ; vide s’il ne l’a pas donné' },
    lieu: { type: 'string', description: 'Adresse ou ville du lavage, telle que le client l’a écrite, en lettres latines ; vide s’il ne l’a pas donnée' } } } })

/** Dire « votre demande est envoyée » sans l'avoir envoyée : le client attendrait un devis que personne ne prépare. */
const ANNONCE_DEVIS = /demande de devis (?:est|a (?:bien )?été|a bien|vient d)|(?:j[’']ai|je viens d[’']) ?(?:bien )?(?:envoy|enregistr|transmi|cré)[^.!?\n]{0,40}devis/i

export type ReponseRobot = { texte: string; devis?: DevisRobot; transmis?: string; remplace?: string; horsZone?: string; cout: number; etapes: number }
type Entrees = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  client: Anthropic; admin: SupabaseClient<any, any, any>; washer: LaveurIA; fiche: FicheRobot; tours: TourRobot[]; maintenant: number
  /** Prévient le laveur. Une erreur ici arrête tout : on ne dit pas « je transmets » si rien n'est parti. */
  transmettre: (question: string, remplace?: string) => Promise<void>
  /** Enregistre la demande de devis de cette conversation. Absent : le laveur ne fait pas de devis dans WashBoard. */
  demanderDevis?: (demande: DemandeRobot) => Promise<{ id: string; nouvelle: boolean }>
  /** Le laveur a répondu : on revient vers le client au lieu de répondre à un message. */
  reprise?: Reprise
}

async function voirCreneaux(e: Entrees, a: Record<string, unknown>): Promise<string> {
  const { fiche, washer, maintenant } = e
  const p = trouverPrestation(fiche.prestations, String(a.prestation ?? ''))
  if (!p) return `Prestation inconnue. Celles du laveur : ${fiche.prestations.map(x => x.name).join(', ')}.`
  const du = String(a.du), au = String(a.au)
  if (![du, au].every(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d))) || au < du) return 'Dates illisibles : utilise AAAA-MM-JJ, la fin après le début.'
  const aujourdhui = aujourdhuiParis(maintenant, fiche.fuseau)
  if (au < aujourdhui) return `Ces dates sont passées : nous sommes le ${aujourdhui}. Si le client parle d’une date à venir, vérifie l’année.`
  const nomType = typeof a.type_vehicule === 'string' ? sansAccents(a.type_vehicule.trim()) : ''
  const type = (p.types as { id: string; nom: string }[]).find(t => sansAccents(t.nom) === nomType)
  // Type inconnu : la durée la plus longue, pour ne jamais annoncer une heure trop courte.
  const duree = type ? dureePour(p, type.id) : Math.max(...(p.vehicle_types as string[]).map(t => dureePour(p, t)))

  const lieux = lieuxPossibles(fiche.centre, p.lieu_restreint)
  const centres = fiche.centre && lieux.includes('centre') ? centresDe(centreRestreint(fiche.centre, identifiantsCentresValides(p.centres_ids)) ?? fiche.centre) : []
  const voulu = typeof a.centre === 'string' ? sansAccents(a.centre.trim()) : ''
  const centre = voulu || !lieux.includes('domicile') ? centres.find(c => voulu && [c.nom, c.adresse].some(x => x && sansAccents(x).includes(voulu))) ?? centres[0] : undefined

  const [reponse, capacite] = await Promise.all([
    // Même lecture que la page de réservation : rendez-vous, congés, Google Agenda, et rien de personnel.
    lireDisponibilites(new NextRequest(`${SITE_URL_FALLBACK}/api/booking-availability?washer_id=${washer.id}`)), capaciteEquipe(e.admin, washer as never),
  ])
  if (!reponse.ok) throw new Error('Lecture des disponibilités impossible')
  const lu = await reponse.json() as { bookings: (RdvDuree & { scheduled_at: string; services?: { duration_minutes: number } | { duration_minutes: number }[] | null })[]; unavailabilities: DayUnavailability[] }
  const limite = ajouterJours(du, MAX_JOURS - 1)
  const jours = heuresLibres({
    du, au: au > limite ? limite : au, aujourdhui, jourMeme: washer.reservation_jour_meme === true, fuseau: fiche.fuseau, maintenant,
    dureeMinutes: duree, capacite, plages: plagesPourLieu(fiche.plages, centre?.id), absences: lu.unavailabilities, heuresDebut: heuresDebutValides(p.heures_debut),
    rendezVous: lu.bookings.map(b => ({ scheduled_at: b.scheduled_at, durationMin: dureeRdv({ ...b, services: null } as RdvDuree, (Array.isArray(b.services) ? b.services[0] : b.services)?.duration_minutes ?? 60) })),
  })
  const nomJour = (d: string) => new Intl.DateTimeFormat('fr-FR', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`))
  if (!jours.length) return 'Aucun jour réservable dans cette période (le jour même n’est peut-être pas ouvert). Essaie les jours suivants.'
  return jours.map(j => `${nomJour(j.date)} ${j.date} : ${j.heures.join(', ') || 'complet ou fermé'}`).join('\n')
}

/** `horsZone` : le lieu refusé, vide s'il est accepté, absent si on n'a pas pu trancher. */
async function verifierAdresse(e: Entrees, a: Record<string, unknown>): Promise<{ texte: string; horsZone?: string }> {
  const texte = (t: string) => ({ texte: t })
  const adresse = String(a.adresse ?? '').trim().slice(0, 200), zone = e.washer.zone_config as ZoneConfig
  if (e.fiche.centre && !e.fiche.centre.domicile) return texte('Le laveur ne se déplace pas : il reçoit au centre.')
  if (!adresse) return texte('Adresse vide.')
  if (!zone?.enabled) return texte('Le laveur n’a pas réglé de zone : tu ne peux pas confirmer. Transmets la question si le lieu semble loin, sinon le client peut réserver.')
  const mesurer = async (lieu: string) => {
    const verdict = (l: string) => verdictZone(zone, l, getMapsApiKey(), { washerId: e.washer.id })
    const v = await verdict(lieu), sansCode = lieu.replace(/^\d{5} (?=\D)/, '')
    // Google situe « 97310 Kourou » hors des routes, et « Kourou » en ville : on réessaie avec le nom seul.
    return v.distance_km === undefined && !v.department && sansCode !== lieu ? verdict(sansCode) : v
  }
  const frais = (e.washer.travel_fee_tiers as { fee?: number }[] | null)?.some(t => t.fee) ? ' Dans la zone, les frais de déplacement s’ajoutent quand même : ne dis jamais que le déplacement est gratuit.' : ''
  const lieux = await lieuxPossiblesDuClient(adresse, e.washer as LaveurSitue)
  const verdicts = await Promise.all(lieux.map(async l => ({ lieu: l.adresse.replace(/, France$/, ''), sur: l.sur, v: await mesurer(l.adresse) })))
  // Dans le doute la réservation laisse passer ; ici on ne promet pas ce qu'on n'a pas pu mesurer.
  const mesures = verdicts.filter(({ v }) => v.distance_km !== undefined || v.department)
  if (!mesures.length) return texte('Impossible de situer cette adresse. Demande la ville et le code postal ; si tu les as déjà, transmets au laveur.')
  const dedans = mesures.filter(({ v }) => v.allowed)
  // Un « non » fait perdre un client : seulement quand on est certain de la ville.
  if (!dedans.length && !mesures.every(m => m.sur)) return texte('Tu n’es pas sûr de la ville. Demande au client son code postal, puis vérifie de nouveau.')
  const refuses = mesures.map(m => m.lieu).join(', ')
  if (!dedans.length) return { horsZone: refuses, texte: `Non, c’est en dehors de la zone du laveur (${refuses}) : la réservation en ligne sera refusée. Si une des RÉPONSES DU LAVEUR parle de ce lieu, c’est elle qui compte : réponds avec elle, sans transmettre et sans donner le lien. Sinon, propose de transmettre la demande.` }
  if (lieux.length === 1) return { horsZone: '', texte: `Oui, c’est dans la zone du laveur (${dedans[0].lieu}).${frais}` }
  return { horsZone: '', texte: `Plusieurs villes portent ce nom. Le laveur se déplace à : ${dedans.map(m => m.lieu).join(', ')}. ${dedans.length > 1 ? 'Demande au client laquelle est la sienne.' : 'Réponds oui pour celle-là en donnant son code postal, sans parler des autres.'}${frais}` }
}

export async function repondreAuClient(e: Entrees): Promise<ReponseRobot> {
  const debut = Date.now(), { fiche, washer } = e
  const quand = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full', timeStyle: 'short', timeZone: fiche.fuseau }).format(e.maintenant)
  const apprises = fiche.apprises.length ? fiche.apprises.map(r => `- ${r.question}\n  Réponse : ${r.reponse}`).join('\n') : 'Aucune pour le moment.'
  const connu = `FICHE\n${fiche.texte}\n\nRÉPONSES DU LAVEUR (écrites par lui, elles comptent plus que la fiche)\n${apprises}`
  const messages: Anthropic.MessageParam[] = messagesRobot(e.tours, quand)
  // Ce qu'il a déjà écrit est passé par le même contrôle : un total annoncé peut être répété.
  const sources = [connu, ...e.tours.filter(t => t.de === 'robot').map(t => t.texte)]
  const reprises = [...e.tours.flatMap(t => (t.reprise ? [t.reprise] : [])), ...(e.reprise ? [e.reprise] : [])]
  sources.push(...[...reprises, ...fiche.apprises].map(r => nombresEnPrix(r.reponse)))
  const systeme = [consignesRobot(washer.name, !!e.demanderDevis), connu].map(text => ({ type: 'text' as const, text, cache_control: { type: 'ephemeral' as const } }))
  const premiere = !e.tours.some(t => t.de !== 'client')
  const dejaHors = e.tours.findLast(t => t.horsZone !== undefined)?.horsZone
  const pourCeClient = [...(dejaHors ? [consigneHorsZone(dejaHors, !!fiche.centre)] : []), ...(reprises.length ? [consigneReprises(washer.name, reprises)] : []), ...(e.reprise ? [consigneDeclic(washer.name)] : [])].map(text => ({ type: 'text' as const, text }))
  if (e.reprise) {
    const dernier = messages.at(-1)
    if (dernier?.role === 'user') dernier.content = `${dernier.content as string}\n\n${DECLIC_REPRISE}`
    else messages.push({ role: 'user', content: DECLIC_REPRISE })
  }
  const secours = `${premiere ? `Bonjour, je suis l’assistant automatique ${deNom(washer.name)}. ` : ''}Je transmets votre question à ${washer.name}, et je reviens vers vous dès que j’ai sa réponse.`
  let cout = 0, transmis: string | undefined, remplace: string | undefined, horsZone: string | undefined, corrige = false, relu = false, etapes = 0, devis: DevisRobot | undefined
  const outils = e.demanderDevis ? [...OUTILS, outilDevis(fiche.objets)] : OUTILS
  const passer = async (question: string, ancienne?: string) => { if (!transmis) { await e.transmettre(question, ancienne); transmis = question; remplace = ancienne } }
  const rendre = (texte: string): ReponseRobot => ({ texte, ...(devis ? { devis } : {}), ...(transmis ? { transmis } : {}), ...(remplace ? { remplace } : {}), ...(horsZone !== undefined ? { horsZone } : {}), cout, etapes })
  /** Le robot n'a pas su répondre proprement : le client n'attend pas pour rien, le laveur est prévenu. */
  const passerLaMain = async (): Promise<ReponseRobot> => {
    // Le laveur a déjà répondu : ses mots, tels quels, valent mieux qu'une nouvelle alerte.
    if (e.reprise) return rendre(`${washer.name} vous répond : ${e.reprise.reponse}`)
    // La demande de devis est partie : le laveur est déjà prévenu, pas besoin d'une alerte de plus.
    if (devis) return rendre(`${premiere ? `Bonjour, je suis l’assistant automatique ${deNom(washer.name)}. ` : ''}Votre demande de devis est envoyée à ${washer.name}, qui vous répondra.`)
    await passer((e.tours.findLast(t => t.de === 'client')!.texte || 'Le client a envoyé des photos.').slice(0, MAX_QUESTION))
    return rendre(secours)
  }

  while (etapes < MAX_ETAPES && Date.now() - debut < TEMPS_MAX_MS) {
    etapes++
    const r = await e.client.messages.create({
      model: MODELE_ROBOT, max_tokens: 3000, tools: outils, messages, output_config: { effort: 'medium' },
      system: [...systeme, ...pourCeClient],
    })
    cout += coutReponse(r.usage)
    if (r.stop_reason === 'tool_use') {
      const resultats: Anthropic.ToolResultBlockParam[] = []
      for (const b of r.content) {
        if (b.type !== 'tool_use') continue
        const a = (b.input ?? {}) as Record<string, unknown>
        let texte: string
        if (b.name === 'transmettre_au_laveur') {
          const question = String(a.question ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_QUESTION)
          if (question && !e.reprise) await passer(question, a.complete_la_precedente === true ? enAttente(e.tours).at(-1) : undefined)
          texte = e.reprise ? 'Inutile : le laveur vient de répondre. Écris au client.' : question ? 'Le laveur est prévenu. Dis-le au client.' : 'Écris la question du client.'
        } else if (b.name === 'verifier_adresse') {
          const v = await verifierAdresse(e, a)
          texte = v.texte
          // Deux villes demandées d'un coup : celle qui passe l'emporte, le lien reste utile.
          if (v.horsZone !== undefined && horsZone !== '') horsZone = v.horsZone
        } else if (b.name === 'demander_un_devis' && e.demanderDevis) {
          const lue = lireDemandeRobot(a, e.tours.filter(t => t.de === 'client').map(t => t.texte).join('\n'), fiche.objets, !!fiche.centre && !fiche.centre.domicile)
          if (!lue.ok) texte = `Pas encore enregistrée. Il manque, écrit par le client : ${lue.manque}. Demande-le-lui.`
          else {
            // Hors zone, la demande passe quand même : c'est au laveur de dire s'il y va, mais il doit le voir.
            const zone = lue.lieu ? await verifierAdresse(e, { adresse: lue.lieu }) : null
            if (zone?.horsZone) lue.demande.besoin += `\nHors de votre zone : ${zone.horsZone}`
            const faite = await e.demanderDevis(lue.demande)
            devis = { id: faite.id, nouvelle: devis?.nouvelle || faite.nouvelle, resume: `${lue.demande.nom}, ${lue.lieu || 'au centre'}, ${lue.demande.objet} : ${lue.demande.besoin}`.replace(/\s+/g, ' ') }
            texte = `${faite.nouvelle ? 'Demande de devis envoyée au laveur' : 'Demande de devis complétée'}. Dis-le au client${zone?.horsZone ? ', et précise que le lieu est en dehors de la zone habituelle : le laveur dira s’il peut venir' : ''}.`
          }
        } else texte = b.name === 'voir_creneaux' ? await voirCreneaux(e, a) : 'Outil inconnu.'
        resultats.push({ type: 'tool_result', tool_use_id: b.id, content: texte })
      }
      messages.push({ role: 'assistant', content: r.content }, { role: 'user', content: resultats })
      continue
    }
    const texte = nettoyerReponse(r.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('\n'), fiche.lien)
    if (r.stop_reason !== 'end_turn' || !texte) return passerLaMain()
    const faux = prixInventes(texte, sources, fiche.calcul)
    if (!faux.length) {
      const hors = horsZone ?? dejaHors
      // Présentation oubliée, ou lien vers une réservation qui sera refusée : une relecture, puis on fait confiance.
      const oublis = [
        premiere && !PRESENTE.test(texte) ? 'tu n’as pas dit que tu es l’assistant automatique du laveur' : '',
        hors && texte.includes(fiche.lien) ? `le lien refuserait une adresse à ${hors} : retire-le, sauf si ce client ${fiche.centre ? 'vient au centre ou ' : ''}se fait laver ailleurs` : '',
        e.demanderDevis && !devis && !e.tours.some(t => t.devis) && ANNONCE_DEVIS.test(texte) ? 'aucune demande de devis n’est enregistrée : appelle demander_un_devis, ou demande au client ce qui manque' : '',
      ].filter(Boolean)
      if (relu || !oublis.length) return rendre(texte)
      relu = true
      messages.push({ role: 'assistant', content: r.content }, { role: 'user', content: `[WashBoard : ce message n'est pas parti : ${oublis.join(' ; ')}. Réécris-le en entier, dans la langue du client, sans parler de cette correction. N'écris que le message au client.]` })
      continue
    }
    if (corrige) return passerLaMain()
    corrige = true
    messages.push({ role: 'assistant', content: r.content }, { role: 'user', content: `[WashBoard : ce message n'est pas parti. Ces montants ne sont écrits nulle part : ${faux.map(n => `${n} €`).join(', ')}. Réécris ta réponse au client avec les seuls prix que tu connais, ou transmets la question. Un total n'est permis qu'avec son calcul sur la même ligne (130 € + 15 € = 145 €), et jamais avec une promotion. Ne parle pas de cette correction${premiere ? ', et présente-toi' : ''}. N'écris que le message au client.]` })
  }
  return passerLaMain()
}
