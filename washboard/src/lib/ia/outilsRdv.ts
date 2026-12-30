import { z } from 'zod'
import { montantPrevu } from '@/lib/cloture'
import { saisieDe } from '@/lib/dateUtils'
import { avecNoteLaveur } from '@/lib/noteLaveur'
import { MOTIF_MAX, supplementsDe } from '@/lib/supplement'
import { prenomDe } from '@/lib/washE/donneesLaveur'
import { Refus, envoyer, identifiant, rdvModifiable, sansAccents, type ContexteIA, type Outil, type Rdv } from './socle'

// Ce que le laveur dit entre deux lavages (Alexandre, 2026-12-30) : l'acompte est arrivé, 20 € de plus, le code du portail. En essai (`terrainOuvert`).
// Chaque écriture passe par la route de l'écran, qui prévient elle-même le client quand le prix change : la réponse dit s'il l'a été.

const PREVENU = 'Si le client a réservé en ligne (reserve_en_ligne), il reçoit un e-mail avec le nouveau prix : dis-le au laveur avant.'
const prix = (b: Rdv, booked_price: unknown) => montantPrevu({ ...b, booked_price: Number(booked_price ?? b.booked_price ?? 0) } as never)

async function chevauchements(ctx: ContexteIA, b: Rdv, fin: string): Promise<number> {
  const { data, error } = await ctx.admin.from('bookings').select('scheduled_at').eq('washer_id', ctx.washer.id).neq('status', 'cancelled').neq('id', b.id)
    .gt('scheduled_at', new Date(b.scheduled_at).toISOString()).lt('scheduled_at', new Date(fin).toISOString())
  if (error) throw new Error('Lecture du planning impossible')
  return (data ?? []).length
}

export const OUTILS_RDV: Record<string, Outil> = {
  noter_acompte: {
    titre: 'Noter un acompte reçu', lecture: false, essai: 'seul', schema: z.object({ id: identifiant, recu: z.boolean().describe('true = argent reçu ; false = corriger une erreur') }),
    description: 'Note que l’acompte d’un rendez-vous est arrivé (« j’ai reçu l’acompte de Thomas »). Le laveur doit l’avoir vu sur son compte : WashBoard ne le vérifie pas. Ne confirme pas le rendez-vous : s’il est en attente, propose ensuite confirmer_rendez_vous.',
    async faire(ctx, a) {
      const b = await rdvModifiable(ctx, a.id)
      if (!b.acompte_statut) throw new Refus('Ce rendez-vous ne demande pas d’acompte.')
      if ((b.acompte_statut === 'recu') === a.recu) return { fait: false, raison: a.recu ? 'Cet acompte est déjà noté comme reçu.' : 'Cet acompte n’est pas noté comme reçu.' }
      await envoyer(ctx, 'PATCH', `/api/bookings/${b.id}`, { acompte_recu: a.recu })
      return { fait: true, client: prenomDe(b.client_name), acompte: { montant_euros: Number(b.acompte_montant ?? 0), recu: a.recu }, rendez_vous_encore_a_confirmer: b.status === 'pending', client_prevenu: false }
    },
  },
  supplement_rendez_vous: {
    titre: 'Ajouter ou retirer un supplément', lecture: false, destructif: true, essai: 'seul',
    schema: z.object({ id: identifiant, action: z.enum(['ajouter', 'retirer']), motif: z.string().min(1).max(MOTIF_MAX).describe('Ce que lira le client : « Poils de chien »'), montant_euros: z.number().positive().max(10_000).optional().describe('Obligatoire pour ajouter : le supplément, pas le prix total') }),
    description: `Ajoute un montant au prix d’un rendez-vous (« 20 € de plus, il y avait des poils »), ou retire un supplément déjà mis. Redis le prénom, le motif et le montant, et attends l’accord. ${PREVENU}`,
    async faire(ctx, a) {
      const b = await rdvModifiable(ctx, a.id)
      let r: Record<string, unknown>
      if (a.action === 'ajouter') {
        if (!a.montant_euros) throw new Refus('Donne le montant du supplément.')
        r = await envoyer(ctx, 'POST', `/api/bookings/${b.id}/supplement`, { motif: a.motif, montant: a.montant_euros })
      } else {
        const mis = supplementsDe(b as never), trouves = mis.filter(s => sansAccents(s.label).includes(sansAccents(a.motif.trim())))
        if (trouves.length !== 1) throw new Refus(mis.length ? `Lequel retirer ? ${mis.map(s => `${s.label} (${s.price} €)`).join(', ')}.` : 'Ce rendez-vous n’a pas de supplément.')
        r = await envoyer(ctx, 'DELETE', `/api/bookings/${b.id}/supplement`, { id: trouves[0].id })
      }
      return { fait: true, client: prenomDe(b.client_name), ancien_prix_euros: prix(b, b.booked_price), prix_euros: prix(b, r.booked_price), client_prevenu: !!r.client_prevenu }
    },
  },
  baisser_prix_rendez_vous: {
    titre: 'Baisser le prix d’un rendez-vous', lecture: false, destructif: true, essai: 'seul', schema: z.object({ id: identifiant, nouveau_prix_euros: z.number().min(0).max(100_000).describe('Prix TOTAL après la remise') }),
    description: `Fait une remise sur UN rendez-vous. « 10 € de moins » : calcule le nouveau total à partir de prix_euros. Redis l’ancien et le nouveau prix, et attends l’accord. Pour augmenter, utilise supplement_rendez_vous. ${PREVENU}`,
    async faire(ctx, a) {
      const b = await rdvModifiable(ctx, a.id)
      const r = await envoyer(ctx, 'POST', `/api/bookings/${b.id}/remise`, { prix: a.nouveau_prix_euros })
      return { fait: true, client: prenomDe(b.client_name), ancien_prix_euros: prix(b, b.booked_price), prix_euros: prix(b, r.booked_price), client_prevenu: !!r.client_prevenu }
    },
  },
  prestation_rendez_vous: {
    titre: 'Ajouter ou retirer une prestation du rendez-vous', lecture: false, destructif: true, essai: 'seul',
    schema: z.object({ id: identifiant, action: z.enum(['ajouter', 'retirer']), prestation_id: identifiant.describe('Lu dans voir_prestations') }),
    description: `Ajoute à un rendez-vous une prestation du catalogue, ou la retire : le prix ET la durée changent. Redis le prénom et la prestation, et attends l’accord. Si la réponse signale un chevauchement, dis-le au laveur. ${PREVENU}`,
    async faire(ctx, a) {
      const b = await rdvModifiable(ctx, a.id)
      const r = await envoyer(ctx, a.action === 'ajouter' ? 'POST' : 'DELETE', `/api/bookings/${b.id}/prestations`, { service_id: a.prestation_id })
      const fin = typeof r.ends_at === 'string' ? r.ends_at : null
      const genes = fin && a.action === 'ajouter' ? await chevauchements(ctx, b, fin).catch(() => null) : 0
      return {
        fait: true, client: prenomDe(b.client_name), ancien_prix_euros: prix(b, b.booked_price), prix_euros: prix(b, r.booked_price), fin: fin ? saisieDe(new Date(fin), ctx.fuseau).heure : null,
        ...(genes === null ? { attention: 'Le planning n’a pas pu être vérifié : regarde si le rendez-vous suivant tient toujours.' } : genes ? { attention: 'Le rendez-vous dure plus longtemps et chevauche maintenant le suivant.' } : {}),
        client_prevenu: !!r.client_prevenu,
      }
    },
  },
  noter_rendez_vous: {
    titre: 'Ajouter une note au rendez-vous', lecture: false, essai: 'seul', schema: z.object({ id: identifiant, note: z.string().min(1).max(300) }),
    description: 'Ajoute une note à un rendez-vous (« code du portail 1234 »), sans effacer ce qui est déjà écrit. Tu la reliras dans voir_planning. Si la réponse dit que le client la verra, préviens le laveur.',
    async faire(ctx, a) {
      const b = await rdvModifiable(ctx, a.id)
      await envoyer(ctx, 'PATCH', `/api/bookings/${b.id}`, { notes: avecNoteLaveur(b.notes, a.note) })
      return {
        fait: true, client: prenomDe(b.client_name), note: a.note,
        // L'e-mail de confirmation reprend les notes du rendez-vous.
        ...(b.status === 'pending' && b.client_email?.trim() ? { attention: 'Ce rendez-vous n’est pas encore confirmé : le client verra cette note dans son e-mail de confirmation.' } : {}),
      }
    },
  },
}
