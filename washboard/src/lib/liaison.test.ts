import { describe, expect, it } from 'vitest'
import { lireDemandeRecue, liaisonOuverte } from './liaison'
import { requiredPlan } from './plan'

const lire = (c: Record<string, unknown>) => { const r = lireDemandeRecue(c); if (!r.ok) throw new Error(r.erreur); return r.demande }

describe('lireDemandeRecue', () => {
  it('champs simples en français', () => {
    expect(lire({ nom: ' Camille Durand ', telephone: '06 00 00 00 01', email: 'Camille@Exemple.fr', prestation: 'Canapé 3 places', message: 'Taches', source: 'Pub canapé', reference: 'r1' }))
      .toEqual({ nom: 'Camille Durand', telephone: '0600000001', email: 'camille@exemple.fr', adresse: '', objet: 'Canapé 3 places', besoin: 'Taches', source: 'Pub canapé', reference: 'r1' })
  })

  it('formulaire Meta : field_data, préfixe « p: », question libre gardée avec son nom, technique ignoré', () => {
    const d = lire({ leadgen_id: '987', id: 'x', created_time: '2026', form_id: '4', campaign_name: 'Canapés', field_data: [
      { name: 'full_name', values: ['Léo Petit'] }, { name: 'phone_number', values: ['p:+33600000002'] }, { name: 'combien_de_places_?', values: ['3', 'angle'] }, { name: 'city', values: ['Cergy'] }] })
    expect(d).toMatchObject({ nom: 'Léo Petit', telephone: '0600000002', email: '', adresse: '', objet: 'À préciser', source: 'Canapés', reference: '987' })
    expect(d.besoin).toBe('combien de places ? : 3, angle\nVille : Cergy')
  })

  it('Google Ads : user_column_data', () => {
    expect(lire({ lead_id: 'g1', google_key: 'secret', user_column_data: [{ column_id: 'FULL_NAME', string_value: 'Zoé Roy' }, { column_id: 'EMAIL', string_value: 'zoe@exemple.fr' }] }))
      .toMatchObject({ nom: 'Zoé Roy', email: 'zoe@exemple.fr', telephone: '', reference: 'g1', besoin: '' })
  })

  it('prénom et nom séparés, adresse complétée par la ville, objet rangé sous data', () => {
    expect(lire({ data: { prenom: 'Ana', nom: 'Lopez', tel: '0600000003', rue: '4 rue Haute', cp: 95000, ville: 'Cergy' } }))
      .toMatchObject({ nom: 'Ana Lopez', adresse: '4 rue Haute, 95000 Cergy' })
    expect(lire({ first_name: 'Ana', last_name: 'Lopez', email: 'a@b.fr' }).nom).toBe('Ana Lopez')
  })

  it('questions écrites librement : reconnues par ressemblance', () => {
    expect(lire({ 'Quel est votre nom ?': 'Ana Lopez', 'Votre numéro de téléphone': '06 00 00 00 05', 'Où vous écrire ?': 'ana@exemple.fr', 'Votre adresse': '4 rue Haute', 'Votre ville': 'Cergy', 'Quelle prestation ?': 'Canapé', "Nom de l'entreprise": 'Lopez SARL' }))
      .toMatchObject({ nom: 'Ana Lopez', telephone: '0600000005', email: 'ana@exemple.fr', adresse: '4 rue Haute, Cergy', objet: 'Canapé', besoin: "Nom de l'entreprise : Lopez SARL" })
  })

  it('Tally : libellés, choix par numéro, cases répétées et fichiers', () => {
    const d = lire({ eventId: 'e', eventType: 'FORM_RESPONSE', createdAt: '2027', data: { responseId: 'rep1', submissionId: 'sub1', formId: 'f', formName: 'Devis canapé', fields: [
      { key: 'q1', label: 'Votre prénom', type: 'INPUT_TEXT', value: 'Ana' }, { key: 'q2', label: 'Téléphone', type: 'INPUT_PHONE_NUMBER', value: '+33600000006' },
      { key: 'q3', label: 'Taille', type: 'MULTIPLE_CHOICE', value: ['b'], options: [{ id: 'a', text: '2 places' }, { id: 'b', text: '3 places' }] },
      { key: 'q4', label: 'Options', type: 'CHECKBOXES', value: null }, { key: 'q4_a', label: 'Options (Tapis)', type: 'CHECKBOXES', value: false },
      { key: 'q5', label: 'Photo', type: 'FILE_UPLOAD', value: [{ id: 'x', name: 'a.jpg', url: 'https://exemple.fr/a.jpg' }] }] } })
    expect(d).toMatchObject({ nom: 'Ana', telephone: '0600000006', source: 'Devis canapé', reference: 'rep1', besoin: 'Taille : 3 places\nPhoto : https://exemple.fr/a.jpg' })
  })

  it('Typeform : la question est retrouvée dans la description du formulaire', () => {
    const d = lire({ event_id: 'e', form_response: { form_id: 'f', token: 't', definition: { fields: [{ id: '1', title: 'Votre nom' }, { id: '2', title: 'Taille' }] }, answers: [
      { type: 'text', text: 'Léo Petit', field: { id: '1' } }, { type: 'choice', choice: { label: 'Angle' }, field: { id: '2' } },
      { type: 'email', email: 'leo@exemple.fr', field: { id: '3', ref: 'contact' } }, { type: 'number', number: 3, field: { id: '4' } }] } })
    expect(d).toMatchObject({ nom: 'Léo Petit', email: 'leo@exemple.fr', reference: null, besoin: 'Taille : Angle\nquestion : 3' })
  })

  it('objets emboîtés : le nom du formulaire n’est pas celui du client', () => {
    expect(lire({ form: { name: 'Contact', id: 4 }, contact: { name: { first: 'Ana', last: 'Lopez' }, email: 'ana@exemple.fr' }, lignes: [{ remarque: 'Étage 2' }] }))
      .toMatchObject({ nom: 'Ana Lopez', source: 'Contact', besoin: 'remarque : Étage 2' })
  })

  it('sans moyen de contact : refusé ; une coordonnée illisible reste visible', () => {
    expect(lireDemandeRecue({ nom: 'X', telephone: '12' }).ok).toBe(false)
    expect(lireDemandeRecue({}).ok).toBe(false)
    expect(lire({ telephone: '12', email: 'a@b.fr' })).toMatchObject({ nom: 'a@b.fr', telephone: '', besoin: 'Téléphone : 12' })
    expect(lire({ telephone: '0600000004', email: 'pas un mail' }).besoin).toBe('E-mail : pas un mail')
  })

  it('longueurs bornées, valeurs étranges ignorées', () => {
    const d = lire({ email: 'a@b.fr', nom: 'n'.repeat(500), objet: 'o'.repeat(500), message: 'm'.repeat(9000), vide: null, liste: [null, { name: 'q', value: true }, {}], mail: 'a@b.fr' })
    expect([d.nom.length, d.objet.length, d.besoin.length]).toEqual([100, 60, 1500])
  })
})

it('ouvert à tous les laveurs, sauf la démo ; dès le Starter', () => {
  expect(['autonettoyage', 'un-laveur', 'demo-eclat-mobile', '', null].map(liaisonOuverte)).toEqual([true, true, false, false, false])
  expect([requiredPlan('facturation'), requiredPlan('assistants_ia')]).toEqual(['starter', 'starter'])
})
