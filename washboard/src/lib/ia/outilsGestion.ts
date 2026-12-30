import { z } from 'zod'
import { LIBELLE_RYTHME, REMISE_MAX, RYTHMES, estRythme, type Rythme } from '@/lib/contrats'
import { contratsPermis, lireModeles, listerContrats, type LaveurContrat } from '@/lib/contratsServeur'
import { instantSaisi, saisieDe } from '@/lib/dateUtils'
import { CATEGORIES_DEPENSE } from '@/lib/depenses'
import { aComptesEmployes, promosOuvertes } from '@/lib/plan'
import { MOIS_INACTIFS_CHOIX, PROMO_MESSAGE_MAX, PROMO_SUJET_MAX, type AudiencePromo } from '@/lib/promosLimites'
import { preparerPromo } from '@/lib/promosServeur'
import { prenomDe } from '@/lib/washE/donneesLaveur'
import { verifierCreneau } from './creneau'
import { Refus, envoyer, forcer, heure, identifiant, jour, ligneDe, rdvModifiable, sansAccents, verifierCompta, type ContexteIA, type Outil, type Rdv } from './socle'

// Ce qui fait tourner l'entreprise (Alexandre, 2026-12-30) : contrats, dépenses du mois, promos par e-mail, qui fait quel lavage. En essai (`terrainOuvert`).
//
// Restent dans l'application : signer (le tracé se fait au doigt), le lien de signature (qui l'a peut signer), les comptes des employés (mot de passe).
// D'une promo, l'assistant ne connaît que le NOMBRE de clients : jamais la liste, qui porte les noms et les e-mails.

const ECRAN_CONTRATS = 'WashBoard, « Abonnements et contrats »'
const RYTHMES_IA = RYTHMES as unknown as [Rythme, ...Rythme[]]
const euros = z.number().min(0).max(100_000)

// ─── Contrats ───────────────────────────────────────────────────────────────

function verifierContrats(ctx: ContexteIA): LaveurContrat {
  const w = ctx.washer as unknown as LaveurContrat
  if (!contratsPermis(w)) throw new Refus('Les contrats ne sont pas compris dans l’offre de ce laveur.')
  return w
}
const STATUTS: Record<string, string> = { envoye: 'à signer par le client', actif: 'en cours', arrete: 'arrêté', refuse: 'refusé par le client' }
/** Le nom de l'entreprise s'il y en a une, sinon le prénom seul. */
const clientDe = (c: { entreprise?: string | null; nom?: string | null }) => c.entreprise?.trim() || prenomDe(c.nom ?? '') || 'client'
const offresPourIA = (r: Record<Rythme, { actif: boolean; remise: number }>) => RYTHMES.map(x => ({ rythme: x, propose: r[x].actif, remise_pourcent: r[x].remise }))

// ─── Équipe ─────────────────────────────────────────────────────────────────

function verifierEquipe(ctx: ContexteIA) {
  if (!aComptesEmployes(ctx.washer as never)) throw new Refus('La répartition entre laveurs fait partie de l’offre Business.')
}
type MembreEquipe = { id: string; prenom: string; actif: boolean }
/** Prénoms seulement ; deux mêmes prénoms se distinguent par l'initiale du nom. */
export async function lireMembres(ctx: ContexteIA): Promise<MembreEquipe[]> {
  const { data, error } = await ctx.admin.from('washer_members').select('id, name, active').eq('washer_id', ctx.washer.id)
  if (error) throw new Error('Lecture de l’équipe impossible')
  const l = (data ?? []).map(m => ({ id: m.id as string, nom: String(m.name ?? '').trim(), prenom: prenomDe(m.name) || 'laveur', actif: !!m.active }))
  return l.map(({ nom, ...m }) => {
    const initiale = nom.split(/\s+/)[1]?.[0]
    return { ...m, prenom: initiale && l.some(x => x.id !== m.id && sansAccents(x.prenom) === sansAccents(m.prenom)) ? `${m.prenom} ${initiale.toUpperCase()}.` : m.prenom }
  })
}

// ─── Promos ─────────────────────────────────────────────────────────────────

const quiPromo = {
  audience: z.enum(['tous', 'inactifs']).describe('inactifs = pas revenus depuis un moment'),
  pas_revenus_depuis_mois: z.union(MOIS_INACTIFS_CHOIX.map(n => z.literal(n)) as [z.ZodLiteral<3>, z.ZodLiteral<6>, z.ZodLiteral<12>]).optional().describe('Obligatoire avec inactifs'),
}
async function compterPromo(ctx: ContexteIA, a: { audience: AudiencePromo; pas_revenus_depuis_mois?: number }) {
  if (!promosOuvertes(ctx.washer as never)) throw new Refus('Les promos par e-mail ne sont pas comprises dans l’offre de ce laveur.')
  if (a.audience === 'inactifs' && !a.pas_revenus_depuis_mois) throw new Refus('Pas revenus depuis combien de temps : 3, 6 ou 12 mois ?')
  const p = await preparerPromo(ctx.admin, ctx.washer.id, a.audience, a.audience === 'inactifs' ? a.pas_revenus_depuis_mois : undefined, new Date(ctx.maintenant))
  return { nombre: p.destinataires.length, possibles: p.possibles, envoyesCeMois: p.envoyesCeMois }
}

export const OUTILS_GESTION: Record<string, Outil> = {
  voir_contrats: {
    titre: 'Voir mes abonnements et contrats', lecture: true, essai: 'seul', schema: z.object({}),
    description: 'Contrats et abonnements du laveur (100 au plus, les derniers d’abord) : client, prestation, rythme, prix, statut, prochain lavage. dates_a_placer : lavages prévus qui n’ont pas trouvé de créneau, à signaler. Donne aussi l’abonnement proposé aux particuliers : rythmes et remises.',
    async faire(ctx) {
      const w = verifierContrats(ctx)
      const [liste, modeles] = await Promise.all([listerContrats(ctx.admin, w.id), lireModeles(ctx.admin, w.id)])
      return {
        nombre: liste.length,
        contrats: liste.slice(0, 100).map(c => {
          const p = c.prochain ? saisieDe(new Date(c.prochain), ctx.fuseau) : null
          return {
            id: c.id, client: clientDe(c), type: c.genre, statut: STATUTS[c.statut] ?? c.statut, prestation: c.prestation, rythme: LIBELLE_RYTHME[c.rythme] ?? c.rythme,
            prix_euros: c.prix, prix_par: c.forfait ? 'mois' : 'passage', debut: c.premier_le ? saisieDe(new Date(c.premier_le), ctx.fuseau).date : null, fin: c.fin_le,
            prochain_lavage: p, dates_a_placer: c.a_placer, ...(c.importe ? { signe_hors_washboard: true } : {}),
          }
        }),
        abonnement_particuliers: { propose_aux_clients: modeles.particulier.propose, signature_faite: !!modeles.particulier.modele.signature, rythmes: offresPourIA(modeles.particulier.modele.rythmes) },
        contrat_entreprise: { signature_faite: !!modeles.entreprise.modele.signature },
      }
    },
  },
  creer_contrat: {
    titre: 'Créer un contrat', lecture: false, destructif: true, essai: 'seul',
    schema: z.object({
      comment: z.enum(['envoyer', 'preparer', 'deja_signe']).describe('envoyer = le client le reçoit par e-mail pour le signer ; preparer = enregistré, le laveur partage le lien lui-même ; deja_signe = signé sur papier ou ailleurs : les lavages vont tout de suite dans l’agenda, rien n’est envoyé'),
      entreprise: z.string().max(120).optional(), contact: z.string().max(120).optional().describe('Nom de la personne'), siret: z.string().max(40).optional(),
      email: z.string().trim().email().max(200).optional(), telephone: z.string().max(30).optional(), adresse: z.string().min(5).max(300).describe('Adresse des lavages'),
      lignes: z.array(z.object({ designation: z.string().min(1).max(120), quantite: z.number().int().min(1).max(200), prix_euros: euros.optional().describe('Prix unitaire ; inutile avec un forfait par mois') })).min(1).max(12),
      rythme: z.enum(RYTHMES_IA).describe('quinzaine = toutes les 2 semaines ; trimestre = tous les 3 mois'),
      forfait_par_mois_euros: z.number().positive().max(100_000).optional().describe('Seulement si le client paie un montant fixe par mois ; sinon il paie à chaque passage'),
      duree_minutes: z.number().int().min(30).max(600).describe('Durée d’un passage'), date: jour.describe('Premier passage, ou prochain si déjà signé'), heure,
      engagement_mois: z.union([z.literal(3), z.literal(6), z.literal(12)]).optional().describe('Absent = sans date de fin'), fin: jour.optional().describe('Seulement avec deja_signe : dernier jour écrit sur le contrat'),
    }),
    description: 'Crée un contrat de lavages réguliers, surtout pour une entreprise. Demande toute information manquante, n’invente rien : ni prix, ni durée, ni SIRET. Redis le client, les lignes, le total, le rythme, la durée et le premier passage, et ce que le client va recevoir, puis attends l’accord. Une fois signé, les lavages vont tout seuls dans l’agenda.',
    async faire(ctx, a) {
      verifierContrats(ctx)
      const existant = a.comment === 'deja_signe'
      if (!a.forfait_par_mois_euros && a.lignes.some((l: { prix_euros?: number }) => l.prix_euros === undefined)) throw new Refus('Donne le prix de chaque ligne, ou un forfait par mois.')
      if (!existant && a.fin) throw new Refus('Pour un contrat à signer, donne engagement_mois plutôt qu’une date de fin.')
      if (existant && a.engagement_mois) throw new Refus('Pour un contrat déjà signé, donne la date de fin écrite dessus plutôt que engagement_mois.')
      const r = await envoyer(ctx, 'POST', '/api/contrats', {
        existant, envoyer: a.comment === 'envoyer', entreprise: a.entreprise ?? '', nom: a.contact ?? '', siret: a.siret ?? '', email: a.email ?? '', telephone: a.telephone ?? '', adresse: a.adresse,
        lignes: a.lignes.map((l: { designation: string; quantite: number; prix_euros?: number }) => ({ designation: l.designation, quantite: l.quantite, prix: l.prix_euros ?? 0 })),
        rythme: a.rythme, forfait: a.forfait_par_mois_euros ?? null, dureeMinutes: a.duree_minutes, premierLe: instantSaisi(a.date, a.heure, ctx.fuseau).toISOString(), mois: a.engagement_mois ?? null, finLe: a.fin ?? null,
      }) as { id?: string; envoye?: boolean; poses?: number; aPlacer?: string[] }
      if (existant) return { fait: true, id: r.id, client: clientDe({ entreprise: a.entreprise, nom: a.contact }), lavages_ajoutes_a_l_agenda: r.poses ?? 0, dates_a_placer: r.aPlacer ?? [], client_prevenu: false }
      return {
        fait: true, id: r.id, client: clientDe({ entreprise: a.entreprise, nom: a.contact }), a_signer: true, client_prevenu: !!r.envoye,
        ...(r.envoye ? {} : { a_faire: `${a.comment === 'envoyer' ? 'L’e-mail n’est pas parti, mais le contrat est enregistré : ne le recrée pas. ' : ''}Le lien à envoyer au client se copie dans ${ECRAN_CONTRATS}.` }),
      }
    },
  },
  agir_sur_contrat: {
    titre: 'Renvoyer, arrêter ou compléter un contrat', lecture: false, destructif: true, essai: 'seul',
    schema: z.object({
      id: identifiant.describe('Lu dans voir_contrats'), action: z.enum(['renvoyer', 'arreter', 'placer_une_date', 'ignorer_une_date', 'effacer']),
      date_prevue: jour.optional().describe('La date lue dans dates_a_placer, pour placer ou ignorer'), date: jour.optional().describe('Nouveau jour du lavage, pour placer'), heure: heure.optional(), forcer,
    }),
    description: 'renvoyer : le client reçoit de nouveau l’e-mail pour signer. arreter : DÉFINITIF, annule les lavages à venir du contrat et prévient le client. placer_une_date / ignorer_une_date : règle un lavage de dates_a_placer. effacer : un contrat jamais signé. Redis le client et la conséquence, et attends l’accord.',
    async faire(ctx, a) {
      verifierContrats(ctx)
      const c = await ligneDe(ctx, 'contrats', a.id, 'Contrat'), route = `/api/contrats/${c.id}` as const, client = clientDe(c)
      if (a.action === 'effacer') { await envoyer(ctx, 'DELETE', route); return { fait: true, client, efface: true, client_prevenu: false } }
      if (a.action === 'renvoyer') { await envoyer(ctx, 'POST', route, { action: 'envoyer' }); return { fait: true, client, client_prevenu: true } }
      if (a.action === 'arreter') { await envoyer(ctx, 'POST', route, { action: 'arreter' }); return { fait: true, client, arrete: true, client_prevenu: !!c.email?.trim() } }
      const attente = (c.a_placer ?? []) as string[]
      if (!a.date_prevue || !attente.includes(a.date_prevue)) throw new Refus(attente.length ? `Quelle date régler ? ${attente.join(', ')}.` : 'Ce contrat n’a aucune date à placer.')
      if (a.action === 'ignorer_une_date') { await envoyer(ctx, 'POST', route, { action: 'ignorer', date: a.date_prevue }); return { fait: true, client, ignoree: a.date_prevue, client_prevenu: false } }
      if (!a.date || !a.heure) throw new Refus('Donne le jour et l’heure du lavage.')
      const debut = instantSaisi(a.date, a.heure, ctx.fuseau)
      await verifierCreneau(ctx, debut, Number(c.duree_minutes) || 60, null, a.forcer)
      await envoyer(ctx, 'POST', route, { action: 'placer', date: a.date_prevue, scheduled_at: debut.toISOString() })
      return { fait: true, client, lavage: { date: a.date, heure: a.heure }, client_prevenu: false }
    },
  },
  regler_abonnement: {
    titre: 'Régler l’abonnement des particuliers', lecture: false, destructif: true, essai: 'seul',
    schema: z.object({
      propose_aux_clients: z.boolean().optional(),
      rythmes: z.array(z.object({ rythme: z.enum(RYTHMES_IA), propose: z.boolean().optional(), remise_pourcent: z.number().int().min(0).max(REMISE_MAX).optional() })).min(1).max(4).optional(),
    }),
    description: 'Règle l’abonnement proposé aux particuliers après leur réservation : visible ou non, rythmes proposés et remise de chacun. Les abonnements déjà signés gardent leur prix. La signature du laveur et les textes du contrat se font dans l’application : sans signature, l’abonnement ne peut pas être proposé.',
    async faire(ctx, a) {
      const w = verifierContrats(ctx)
      if (a.propose_aux_clients === undefined && !a.rythmes) throw new Refus('Aucun changement demandé.')
      const { modele, propose } = (await lireModeles(ctx.admin, w.id)).particulier
      const rythmes = { ...modele.rythmes }
      for (const r of (a.rythmes ?? []) as { rythme: Rythme; propose?: boolean; remise_pourcent?: number }[]) {
        if (!estRythme(r.rythme)) continue
        rythmes[r.rythme] = { actif: r.propose ?? rythmes[r.rythme].actif, remise: r.remise_pourcent ?? rythmes[r.rythme].remise }
      }
      const visible = a.propose_aux_clients ?? propose
      await envoyer(ctx, 'PUT', '/api/contrats', { genre: 'particulier', modele: { ...modele, rythmes }, propose: visible })
      return { fait: true, avant: { propose_aux_clients: propose, rythmes: offresPourIA(modele.rythmes) }, maintenant: { propose_aux_clients: visible, rythmes: offresPourIA(rythmes) } }
    },
  },

  voir_depenses_mensuelles: {
    titre: 'Voir mes dépenses mensuelles', lecture: true, essai: 'seul', schema: z.object({}),
    description: 'Dépenses qui reviennent chaque mois (assurance, téléphone, crédit…) : montant, jour du mois, en cours ou en pause, et le total par mois de celles en cours.',
    async faire(ctx) {
      verifierCompta(ctx)
      const { data, error } = await ctx.admin.from('washer_recurring_expenses').select('*').eq('washer_id', ctx.washer.id).order('created_at')
      if (error) throw new Error('Lecture des dépenses mensuelles impossible')
      const l = (data ?? []) as Rdv[]
      return {
        total_par_mois_euros: Math.round(l.filter(x => x.active).reduce((n, x) => n + Number(x.amount), 0) * 100) / 100,
        depenses: l.map(x => ({ id: x.id, libelle: x.label, categorie: x.category, montant_euros: Number(x.amount), jour_du_mois: x.day_of_month, en_cours: !!x.active })),
      }
    },
  },
  enregistrer_depense_mensuelle: {
    titre: 'Ajouter ou modifier une dépense mensuelle', lecture: false, destructif: true, essai: 'seul',
    schema: z.object({
      id: identifiant.optional().describe('Pour en modifier une ; absent = nouvelle'), libelle: z.string().trim().min(1).max(120).optional(), categorie: z.enum(CATEGORIES_DEPENSE.map(c => c.value)).optional(),
      montant_euros: z.number().positive().max(1_000_000).optional(), jour_du_mois: z.number().int().min(1).max(28).optional(), en_cours: z.boolean().optional().describe('false = en pause'),
    }),
    description: 'Enregistre une dépense qui revient tous les mois (« 45 € d’assurance le 5 »), en modifie une, la met en pause ou la reprend. Elle s’ajoute ensuite toute seule aux dépenses de chaque mois. Un nouveau montant vaut pour les mois pas encore comptés. Pour une dépense unique, utilise ajouter_depense.',
    async faire(ctx, a) {
      verifierCompta(ctx)
      const champs = Object.fromEntries(Object.entries({ label: a.libelle, category: a.categorie, amount: a.montant_euros, day_of_month: a.jour_du_mois, active: a.en_cours }).filter(([, v]) => v !== undefined))
      if (a.id) {
        if (!Object.keys(champs).length) throw new Refus('Aucun changement demandé.')
        const d = await ligneDe(ctx, 'washer_recurring_expenses', a.id, 'Dépense mensuelle')
        await envoyer(ctx, 'PATCH', `/api/expenses/recurring/${d.id}`, champs)
        return { fait: true, avant: { libelle: d.label, categorie: d.category, montant_euros: Number(d.amount), jour_du_mois: d.day_of_month, en_cours: !!d.active } }
      }
      if (!a.libelle || !a.montant_euros || !a.jour_du_mois) throw new Refus('Donne le nom, le montant et le jour du mois (1 à 28).')
      const r = await envoyer(ctx, 'POST', '/api/expenses/recurring', { label: a.libelle, category: a.categorie ?? 'autre', amount: a.montant_euros, day_of_month: a.jour_du_mois }) as { recurring?: { id?: string } }
      return { fait: true, id: r.recurring?.id ?? null }
    },
  },
  supprimer_depense_mensuelle: {
    titre: 'Supprimer une dépense mensuelle', lecture: false, destructif: true, essai: 'seul', schema: z.object({ id: identifiant }),
    description: 'Arrête définitivement une dépense mensuelle ; pour une simple pause, utilise enregistrer_depense_mensuelle avec en_cours = false. Redis le nom et le montant, et attends l’accord.',
    async faire(ctx, a) {
      verifierCompta(ctx)
      const d = await ligneDe(ctx, 'washer_recurring_expenses', a.id, 'Dépense mensuelle')
      await envoyer(ctx, 'DELETE', `/api/expenses/recurring/${d.id}`)
      return { fait: true, supprimee: { libelle: d.label, montant_euros: Number(d.amount), jour_du_mois: d.day_of_month } }
    },
  },

  preparer_promo: {
    titre: 'Compter les clients d’une promo', lecture: true, essai: 'seul', schema: z.object(quiPromo),
    description: 'Combien de clients recevraient une promo par e-mail, sans rien envoyer. À lire avant envoyer_promo. Ceux qui se sont désinscrits ou ne veulent plus être contactés sont déjà retirés. Tu ne vois jamais qui ils sont.',
    async faire(ctx, a) {
      const p = await compterPromo(ctx, a)
      return { clients: p.nombre, envois_possibles_maintenant: p.possibles, deja_envoyes_ce_mois: p.envoyesCeMois }
    },
  },
  envoyer_promo: {
    titre: 'Envoyer une promo par e-mail', lecture: false, destructif: true, essai: 'seul',
    schema: z.object({
      a: z.enum(['moi', 'clients']).describe('moi = un essai, reçu par le laveur seulement'), ...quiPromo, audience: quiPromo.audience.optional(),
      objet: z.string().trim().min(1).max(PROMO_SUJET_MAX), message: z.string().trim().min(1).max(PROMO_MESSAGE_MAX).describe('Texte simple. {prenom} est remplacé par le prénom de chaque client. Le lien de réservation et la désinscription sont ajoutés tout seuls'),
      code_promo: z.string().max(40).optional().describe('Code existant, lu dans voir_promotions'), nombre_de_clients: z.number().int().min(1).optional().describe('Le nombre lu dans preparer_promo et annoncé au laveur ; obligatoire pour clients'),
    }),
    description: 'Envoie une promo par e-mail. IMPOSSIBLE À ANNULER. Propose d’abord un essai au laveur (a = moi). Avant l’envoi aux clients : lis preparer_promo, montre l’objet, le message ENTIER et le nombre de clients, puis attends un accord clair pour cet envoi. N’invente ni remise, ni date. Un accord vaut pour un seul envoi.',
    async faire(ctx, a) {
      const corps: Record<string, unknown> = { sujet: a.objet, message: a.message }
      if (a.code_promo) {
        const { data, error } = await ctx.admin.from('codes_promo').select('id, code').eq('washer_id', ctx.washer.id)
        if (error) throw new Error('Lecture des codes promo impossible')
        const code = (data ?? []).find(c => sansAccents(String(c.code)) === sansAccents(a.code_promo.trim()))
        if (!code) throw new Refus('Ce code promo n’existe pas. Lis voir_promotions, ou crée-le avant.')
        corps.codeId = code.id
      }
      let nombre = 0
      if (a.a === 'moi') {
        if (!promosOuvertes(ctx.washer as never)) throw new Refus('Les promos par e-mail ne sont pas comprises dans l’offre de ce laveur.')
      } else {
        if (!a.audience) throw new Refus('À qui l’envoyer : à tous les clients, ou à ceux qui ne sont pas revenus ?')
        nombre = (await compterPromo(ctx, a)).nombre
        if (!nombre) throw new Refus('Aucun client à qui envoyer cette promo.')
        // Le nombre annoncé au laveur doit être le vrai : sinon il a dit oui à autre chose.
        if (a.nombre_de_clients !== nombre) throw new Refus(`Rien n’est parti. Cette promo toucherait ${nombre} client${nombre > 1 ? 's' : ''} : dis-le au laveur et attends son accord, puis recommence avec nombre_de_clients = ${nombre}.`)
        Object.assign(corps, { audience: a.audience, ...(a.audience === 'inactifs' ? { moisInactifs: a.pas_revenus_depuis_mois } : {}) })
      }
      const r = await envoyer(ctx, 'POST', '/api/promos', { action: a.a === 'moi' ? 'test' : 'envoyer', ...corps }).catch(e => {
        if (e instanceof Refus) throw e
        // Une coupure ne dit pas si les e-mails sont partis : recommencer les enverrait peut-être deux fois.
        throw new Refus('WashBoard n’a pas confirmé l’envoi. Ne recommence pas : le laveur doit d’abord regarder l’historique dans « Offres à mes clients ».')
      })
      if (a.a === 'moi') return { fait: true, essai_envoye_au_laveur: true, clients_prevenus: 0 }
      return { fait: true, envoyes: r.envoyes, non_partis: r.echecs }
    },
  },

  voir_equipe: {
    titre: 'Voir mon équipe de laveurs', lecture: true, essai: 'seul', schema: z.object({}),
    description: 'Les laveurs (employés) de l’entreprise, avec l’identifiant qui sert à leur confier un rendez-vous. Ce sont de vraies personnes, pas les collègues IA. Pour savoir qui fait quoi, lis voir_planning (champ laveur ; null = confié à personne).',
    async faire(ctx) {
      verifierEquipe(ctx)
      const l = await lireMembres(ctx)
      return { laveurs: l.filter(m => m.actif).map(({ id, prenom }) => ({ id, prenom })), comptes_desactives: l.filter(m => !m.actif).map(m => m.prenom) }
    },
  },
  attribuer_rendez_vous: {
    titre: 'Confier un rendez-vous à un laveur', lecture: false, destructif: true, essai: 'seul',
    schema: z.object({ id: identifiant.describe('Le rendez-vous'), laveur_id: identifiant.nullable().describe('Lu dans voir_equipe ; null = ne le confier à personne') }),
    description: 'Confie un rendez-vous à un laveur de l’équipe, ou le lui retire. Refusé s’il a déjà un lavage à cette heure : propose alors un autre laveur, ou echanger_rendez_vous. Pour répartir une journée, annonce toute la répartition en une fois, attends l’accord, puis appelle l’outil pour chaque rendez-vous.',
    async faire(ctx, a) {
      verifierEquipe(ctx)
      const [b, membres] = await Promise.all([rdvModifiable(ctx, a.id), lireMembres(ctx)])
      const m = a.laveur_id ? membres.find(x => x.id === a.laveur_id && x.actif) : null
      if (a.laveur_id && !m) throw new Refus(`Laveur introuvable. L’équipe : ${membres.filter(x => x.actif).map(x => x.prenom).join(', ') || 'personne pour l’instant'}.`)
      const avant = membres.find(x => x.id === b.assigned_member_id)?.prenom ?? null
      if ((b.assigned_member_id ?? null) === a.laveur_id) return { fait: false, raison: m ? `Ce rendez-vous est déjà confié à ${m.prenom}.` : 'Ce rendez-vous n’est confié à personne.' }
      await envoyer(ctx, 'POST', `/api/bookings/${b.id}/assignation`, { membreId: a.laveur_id })
      return { fait: true, client: prenomDe(b.client_name), laveur: m?.prenom ?? null, avant }
    },
  },
  echanger_rendez_vous: {
    titre: 'Échanger deux laveurs', lecture: false, destructif: true, essai: 'seul', schema: z.object({ id: identifiant, avec_id: identifiant.describe('L’autre rendez-vous') }),
    description: 'Échange les laveurs de deux rendez-vous déjà confiés : chacun fait celui de l’autre. Les heures ne changent pas. Redis qui fera quoi, et attends l’accord.',
    async faire(ctx, a) {
      verifierEquipe(ctx)
      if (a.id === a.avec_id) throw new Refus('Donne deux rendez-vous différents.')
      const [x, y, membres] = await Promise.all([rdvModifiable(ctx, a.id), rdvModifiable(ctx, a.avec_id), lireMembres(ctx)])
      await envoyer(ctx, 'POST', `/api/bookings/${x.id}/intervertir`, { avecId: y.id })
      const nom = (id: unknown) => membres.find(m => m.id === id)?.prenom ?? null
      return { fait: true, maintenant: [{ client: prenomDe(x.client_name), laveur: nom(y.assigned_member_id) }, { client: prenomDe(y.client_name), laveur: nom(x.assigned_member_id) }] }
    },
  },
}
