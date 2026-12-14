import { test, expect, type Page } from '@playwright/test'

// Contrat UI sur données fictives. Aucun appel à une base ni création de réservation réelle.
async function fixture(page: Page, chemin = '/dev/booking-preview') {
  await page.clock.setFixedTime(new Date('2026-10-03T10:00:00+02:00'))
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url())
    let body: unknown = {}
    if (url.pathname === '/api/zone/check') body = { allowed: true }
    if (url.pathname === '/api/places/autocomplete') body = { suggestions: [] }
    if (url.pathname === '/api/travel-fee') body = { fee: 10 }
    if (url.pathname === '/api/slots/smart') {
      // Le serveur rend un verdict par horaire : 14:00 est avantageux.
      const heures = (url.searchParams.get('heures') ?? '').split(',')
      body = { infaisables: [], avantageux: heures.filter(h => h === '14:00'), discountType: 'fixed', discountValue: 10 }
    }
    if (url.pathname === '/api/bookings') body = { data: { id: '00000000-0000-4000-8000-000000000099', booked_price: 75 } }
    await route.fulfill({ json: body })
  })
  await page.goto(chemin)
  await expect(page.getByRole('heading', { name: 'Que faut-il laver ?' })).toBeVisible()
}

async function chooseService(page: Page) {
  // La prestation d'abord, puis le véhicule (ses types dépendent de la prestation).
  await page.getByRole('radio', { name: /^Intérieur/ }).check()
  await page.getByLabel('Type de véhicule').getByRole('button', { name: 'Citadine', exact: true }).click()
  await page.getByRole('checkbox', { name: /Shampoing/ }).check()
  await expect(page.locator('.wb-booking-footer')).toContainText('75€')
  await page.getByTestId('booking-continue').click()
}

async function chooseSlot(page: Page) {
  await page.getByLabel('Adresse du lavage').fill('12 rue Mercière, 69002 Lyon')
  await page.getByRole('button', { name: /dimanche 4 octobre/i }).click()
  await page.getByRole('button', { name: /^14 h −10/ }).click()
  await expect(page.locator('.wb-booking-footer')).toContainText('65€')
  await expect(page.getByTestId('booking-continue')).toBeEnabled()
}

test('parcours mobile, prix en direct, retour et confirmation', async ({ page }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  await fixture(page)
  await expect(page.getByTestId('booking-continue')).toBeDisabled()
  await expect(page.locator('.wb-booking-footer')).toContainText('35€')
  await page.screenshot({ path: testInfo.outputPath('01-prestation.png'), scale: 'css' })
  await chooseService(page)
  await chooseSlot(page)
  await page.screenshot({ path: testInfo.outputPath('02-creneau.png'), scale: 'css' })
  await page.getByRole('button', { name: 'Détail du prix' }).click()
  await expect(page.getByRole('dialog')).toContainText('Shampoing des sièges')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await page.getByTestId('booking-continue').click()
  await page.getByLabel('Nom et prénom').fill('Client Démo')
  await page.getByRole('textbox', { name: 'Téléphone', exact: true }).fill('0612345678')
  await page.getByLabel(/Email pour/).fill('client@example.test')
  await page.getByLabel('Modèle du véhicule').fill('Peugeot 208 grise')
  await expect(page.getByTestId('booking-continue')).toBeEnabled()
  await page.getByRole('button', { name: 'Modifier : Où et quand', exact: true }).click()
  await expect(page.getByLabel('Adresse du lavage')).toHaveValue('12 rue Mercière, 69002 Lyon')
  await expect(page.getByTestId('booking-continue')).toBeEnabled()
  await page.getByTestId('booking-continue').click()
  await expect(page.getByLabel('Nom et prénom')).toHaveValue('Client Démo')
  await page.getByLabel('Je réserve pour une entreprise').check()
  await expect(page.getByTestId('booking-continue')).toBeDisabled()
  await page.getByLabel('Nom de l’entreprise').fill('Société Démo')
  await page.getByLabel(/^SIRET/).fill('12345678901234')
  await page.screenshot({ path: testInfo.outputPath('03-contact.png'), fullPage: true })
  await page.getByTestId('booking-continue').click() // vers le récapitulatif
  const request = page.waitForRequest(r => new URL(r.url()).pathname === '/api/bookings' && r.method() === 'POST')
  await page.getByTestId('booking-continue').click()
  const payload = (await request).postDataJSON()
  expect(payload).toMatchObject({ booked_price: 75, smart_discount: 10, is_professional: true, company_name: 'Société Démo' })
  expect(payload.vehicles_detail[0]).toMatchObject({ models: ['Peugeot 208 grise'], addons: [{ id: 'seats' }] })
  await expect(page.getByRole('heading', { name: 'Réservation envoyée !' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  expect(errors).toEqual([])
})

test('centre auto : domicile par défaut, centre sans adresse ni frais ni remise de trajet', async ({ page }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  await fixture(page, '/dev/booking-preview?centre=1')
  await chooseService(page)
  await expect(page.getByRole('radio', { name: 'À domicile' })).toBeChecked()
  await expect(page.getByText(/des frais de déplacement peuvent s’ajouter selon la distance/)).toBeVisible()
  await expect(page.getByLabel('Adresse du lavage')).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('centre-01-domicile.png'), scale: 'css' })
  await page.getByRole('radio', { name: 'En centre auto' }).click()
  await expect(page.getByLabel('Adresse du lavage')).not.toBeVisible()
  await expect(page.getByText('8 avenue Foch, 69006 Lyon')).toBeVisible()
  await page.getByRole('button', { name: /dimanche 4 octobre/i }).click()
  // Pas de remise de créneau avantageux au centre : aucun horaire n'affiche « −10 ».
  await expect(page.getByRole('button', { name: /−10/ })).toHaveCount(0)
  await page.getByRole('button', { name: /^10 h$/ }).click()
  await expect(page.locator('.wb-booking-footer')).toContainText('75€')
  await page.screenshot({ path: testInfo.outputPath('centre-02-centre.png'), scale: 'css' })
  await page.getByTestId('booking-continue').click()
  await expect(page.getByRole('region', { name: 'Où et quand' })).toContainText('en centre auto')
  await page.getByLabel('Nom et prénom').fill('Client Démo')
  await page.getByRole('textbox', { name: 'Téléphone', exact: true }).fill('0612345678')
  await page.getByLabel(/Email pour/).fill('client@example.test')
  await page.getByLabel('Modèle du véhicule').fill('Peugeot 208 grise')
  await page.getByTestId('booking-continue').click() // vers le récapitulatif
  const request = page.waitForRequest(r => new URL(r.url()).pathname === '/api/bookings' && r.method() === 'POST')
  await page.getByTestId('booking-continue').click()
  const payload = (await request).postDataJSON()
  expect(payload).toMatchObject({ lieu: 'centre', address: '8 avenue Foch, 69006 Lyon', travel_fee: 0, is_smart_slot: false, smart_discount: 0 })
  await expect(page.getByRole('heading', { name: 'Réservation envoyée !' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('centre-03-confirmation.png'), fullPage: true })
  expect(errors).toEqual([])
})

test('centre auto seulement : aucun choix, adresse du centre affichée d’office', async ({ page }, testInfo) => {
  await fixture(page, '/dev/booking-preview?centre=2')
  await chooseService(page)
  await expect(page.getByRole('radio', { name: 'À domicile' })).toHaveCount(0)
  await expect(page.getByText('Rendez-vous au centre auto')).toBeVisible()
  await expect(page.getByLabel('Adresse du lavage')).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath('centre-04-seul.png'), scale: 'css' })
})

test('feuille Centre auto de Mon profil', async ({ page }, testInfo) => {
  await page.goto('/dev/booking-preview?mode=centre-auto')
  await expect(page.getByRole('button', { name: 'Oui' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: /^Les deux/ })).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: testInfo.outputPath('centre-05-reglage.png'), scale: 'css' })
  await page.getByRole('button', { name: 'Non' }).click()
  await expect(page.getByText('Adresse du centre')).toHaveCount(0)
})

test('options par véhicule et changement de prestation invalident le créneau', async ({ page }) => {
  await fixture(page)
  await chooseService(page)
  await chooseSlot(page)
  await page.getByRole('button', { name: 'Modifier : Prestation', exact: true }).click()
  await expect(page.getByRole('checkbox', { name: /Shampoing/ })).toBeChecked()
  await page.getByRole('button', { name: 'Ajouter un véhicule (citadine)', exact: true }).click()
  await expect(page.locator('.wb-booking-footer')).toContainText('120€')
  await expect(page.getByRole('checkbox', { name: /Shampoing/ }).nth(0)).toBeChecked()
  await expect(page.getByRole('checkbox', { name: /Shampoing/ }).nth(1)).not.toBeChecked()
  await page.getByRole('checkbox', { name: /Poils/ }).nth(1).check()
  await expect(page.locator('.wb-booking-footer')).toContainText('135€')
  await page.getByTestId('booking-continue').click()
  await expect(page.getByTestId('booking-continue')).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Modifier : Où et quand', exact: true })).not.toBeVisible()
})

test('échec de vérification de zone, reprise et affichage sombre sans débordement', async ({ page }, testInfo) => {
  await fixture(page)
  await chooseService(page)
  await page.route('**/api/zone/check?**', route => route.fulfill({ status: 503, json: {} }))
  await page.getByLabel('Adresse du lavage').fill('12 rue Mercière, 69002 Lyon')
  await expect(page.locator('#wb-section-2').getByRole('alert')).toContainText('Impossible de vérifier')
  await expect(page.getByTestId('booking-continue')).toBeDisabled()
  await page.unroute('**/api/zone/check?**')
  await page.getByRole('button', { name: 'Réessayer', exact: true }).click()
  await expect(page.getByText('Dans le secteur du laveur', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Changer le thème' }).click()
  await page.screenshot({ path: testInfo.outputPath('04-sombre.png'), scale: 'css' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('petit écran, types différents, puis affichage ordinateur', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await fixture(page)
  await page.getByRole('radio', { name: /^Intérieur/ }).check()
  await page.getByLabel('Type de véhicule').getByRole('button', { name: 'Citadine', exact: true }).click()
  await page.getByRole('button', { name: 'Ajouter un véhicule (citadine)', exact: true }).click()
  await page.getByRole('button', { name: 'Mes véhicules sont de types différents' }).click()
  await page.getByRole('button', { name: 'SUV', exact: true }).click()
  await expect(page.locator('.wb-booking-footer')).toContainText('145€')
  await page.getByRole('checkbox', { name: /Shampoing/ }).nth(2).check()
  await expect(page.locator('.wb-booking-footer')).toContainText('175€')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.setViewportSize({ width: 1440, height: 1000 })
  await expect(page.locator('.wb-booking-footer')).toBeInViewport()
  const footer = await page.locator('.wb-booking-footer').boundingBox()
  expect(footer?.width).toBe(512)
  expect(footer?.x).toBe(464)
  await page.screenshot({ path: testInfo.outputPath('05-desktop.png'), scale: 'css' })
})

test('choix de page : erreur sans bascule, enregistrement et réglages conservés', async ({ page }, testInfo) => {
  const requests: unknown[] = []
  let fails = true
  await page.route('**/api/washer', async route => {
    requests.push(route.request().postDataJSON())
    await route.fulfill({ status: fails ? 500 : 200, json: fails ? { error: 'Enregistrement impossible' } : { success: true } })
  })
  // Aperçu des avis (lib/googleReviews.ts) : chargé au montage de l'écran,
  // sans rapport avec ce que ce test vérifie — réponse neutre, pas d'appel réel.
  await page.route('**/api/washer/avis-preview', route => route.fulfill({ json: { aSource: false, aggregate: null } }))
  await page.goto('/dev/booking-preview?mode=settings')
  const perso = page.getByRole('switch', { name: 'Fond et message personnalisés' })
  await expect(perso).not.toBeChecked()
  // Logo et Couleur restent visibles quel que soit le mode depuis le
  // 2026-10-04 (demande d'Alexandre) : seul Fond, lui, reste caché en mode
  // par défaut — c'est donc lui qui marque la bascule ici désormais.
  await expect(page.getByRole('button', { name: /Fond de la page/ })).not.toBeVisible()
  await perso.click()
  await expect(page.getByRole('region', { name: 'Votre page de réservation' }).getByRole('alert')).toHaveText('Enregistrement impossible')
  await expect(perso).not.toBeChecked()
  fails = false
  await perso.click()
  await expect(perso).toBeChecked()
  await expect(page.getByRole('button', { name: /Fond de la page/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Message d’accueil/ })).toContainText('Bienvenue chez Brillance Mobile')
  await perso.click()
  await expect(perso).not.toBeChecked()
  await perso.click()
  await expect(page.getByRole('button', { name: /Message d’accueil/ })).toContainText('Bienvenue chez Brillance Mobile')
  expect(requests).toEqual([{ booking_page_mode: 'custom' }, { booking_page_mode: 'custom' }, { booking_page_mode: 'default' }, { booking_page_mode: 'custom' }])
  await page.screenshot({ path: testInfo.outputPath('choix-page.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('la page classique retrouve son en-tête et son parcours séparé', async ({ page }, testInfo) => {
  await page.route('**/api/**', route => route.fulfill({ json: { bookings: [], unavailabilities: [] } }))
  await page.goto('/dev/booking-preview?mode=custom')
  await expect(page.getByText('Bienvenue chez Brillance Mobile')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Choisissez votre prestation' })).toBeVisible()
  await expect(page.locator('.wb-booking-footer')).toHaveCount(0)
  await page.getByRole('button', { name: /^Intérieur/ }).click()
  await page.locator('[data-testid="vehicle-increment"][data-vehicle-type="citadine"]').click()
  await page.getByPlaceholder('Modèle du véhicule').fill('Peugeot 208 grise')
  await page.getByTestId('service-continue').click()
  await expect(page.getByRole('heading', { name: 'Options & suppléments' })).toBeVisible()
  await page.getByTestId('options-continue').click()
  await expect(page.getByRole('heading', { name: 'Choisissez un créneau' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('page-classique.png'), fullPage: true })
})

test('personnalisation web : les réglages classiques se retrouvent après chaque bascule', async ({ page }) => {
  await page.route('**/api/washer', route => route.fulfill({ json: { success: true } }))
  // Aperçu des avis (lib/googleReviews.ts) : chargé au montage de l'écran,
  // sans rapport avec ce que ce test vérifie — réponse neutre, pas d'appel réel.
  await page.route('**/api/washer/avis-preview', route => route.fulfill({ json: { aSource: false, aggregate: null } }))
  await page.goto('/dev/booking-preview?mode=settings-web')
  await expect(page.locator('#identite')).toHaveCount(1)
  // Logo et Couleur restent visibles quel que soit le mode depuis le
  // 2026-10-04 (demande d'Alexandre) : seul Fond, lui, reste caché en mode
  // par défaut — c'est donc lui qui marque la bascule ici désormais.
  await expect(page.getByRole('heading', { name: 'Fond de la page client', exact: true })).not.toBeVisible()
  await page.getByRole('switch', { name: 'Fond et message personnalisés' }).click()
  await expect(page.getByRole('heading', { name: 'Fond de la page client', exact: true })).toBeVisible()
  await expect(page.locator('textarea')).toHaveValue('Bienvenue chez Brillance Mobile')
  await page.getByRole('switch', { name: 'Fond et message personnalisés' }).click()
  await expect(page.getByRole('heading', { name: 'Fond de la page client', exact: true })).not.toBeVisible()
  await page.getByRole('switch', { name: 'Fond et message personnalisés' }).click()
  await expect(page.locator('textarea')).toHaveValue('Bienvenue chez Brillance Mobile')
})

test('récapitulatif : les coordonnées mènent à une relecture avant de confirmer', async ({ page }, testInfo) => {
  let envois = 0
  page.on('request', r => { if (new URL(r.url()).pathname === '/api/bookings') envois++ })
  await fixture(page)
  await chooseService(page)
  await chooseSlot(page)
  await page.getByTestId('booking-continue').click()
  await page.getByLabel('Nom et prénom').fill('Client Démo')
  await page.getByRole('textbox', { name: 'Téléphone', exact: true }).fill('0612345678')
  await page.getByLabel(/Email pour/).fill('client@example.test')
  await page.getByLabel('Modèle du véhicule').fill('Peugeot 208 grise')
  await page.screenshot({ path: testInfo.outputPath('recap-1-coordonnees.png'), scale: 'css' })
  await expect(page.getByTestId('booking-continue')).toHaveText('Voir le récapitulatif')
  await page.getByTestId('booking-continue').click()
  await expect(page.getByRole('heading', { name: 'Récapitulatif' })).toBeVisible()
  expect(envois).toBe(0)
  await page.screenshot({ path: testInfo.outputPath('recap-2-relecture.png'), scale: 'css' })
  // Revenir en arrière garde la saisie.
  await page.getByRole('button', { name: 'Modifier mes coordonnées' }).click()
  await expect(page.getByLabel('Nom et prénom')).toHaveValue('Client Démo')
  await page.getByTestId('booking-continue').click()
  await page.getByTestId('booking-continue').click()
  await expect.poll(() => envois).toBe(1)
})

test('récapitulatif sur la page personnalisée', async ({ page }, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-10-03T10:00:00+02:00'))
  let envois = 0
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url())
    let body: unknown = {}
    if (url.pathname === '/api/zone/check') body = { allowed: true }
    if (url.pathname === '/api/places/autocomplete') body = { suggestions: [] }
    if (url.pathname === '/api/travel-fee') body = { fee: 0 }
    if (url.pathname === '/api/slots/smart') body = { infaisables: [], avantageux: [], discountType: 'fixed', discountValue: 0 }
    if (url.pathname === '/api/bookings') { envois++; body = { data: { id: '00000000-0000-4000-8000-000000000099', booked_price: 35 } } }
    await route.fulfill({ json: body })
  })
  await page.goto('/dev/booking-preview?mode=custom')
  await page.getByRole('button', { name: /^Extérieur/ }).click()
  await page.locator('[data-testid="vehicle-increment"][data-vehicle-type="citadine"]').click()
  await page.getByPlaceholder('Modèle du véhicule').fill('Peugeot 208 grise')
  await page.getByTestId('service-continue').click()
  await page.getByPlaceholder('12 rue de la Paix, 75001 Paris').fill('12 rue Mercière, 69002 Lyon')
  await page.getByRole('button', { name: '4 octobre', exact: true }).click()
  await page.getByRole('button', { name: '10:00', exact: true }).click()
  await page.getByRole('button', { name: 'Continuer', exact: true }).click()
  await page.getByPlaceholder('Jean Dupont').fill('Client Démo')
  await page.getByPlaceholder('jean@email.com').fill('client@example.test')
  await page.getByRole('textbox', { name: 'Téléphone', exact: true }).fill('0612345678')
  await page.getByRole('button', { name: 'Voir le récapitulatif' }).click()
  await expect(page.getByRole('heading', { name: 'Récapitulatif' })).toBeVisible()
  expect(envois).toBe(0)
  await page.getByRole('heading', { name: 'Récapitulatif' }).scrollIntoViewIfNeeded()
  await page.screenshot({ path: testInfo.outputPath('recap-3-classique.png'), scale: 'css', fullPage: true })
  await page.getByRole('button', { name: 'Retour' }).click()
  await expect(page.getByPlaceholder('Jean Dupont')).toHaveValue('Client Démo')
  await page.getByRole('button', { name: 'Voir le récapitulatif' }).click()
  await page.getByRole('button', { name: 'Confirmer la réservation' }).click()
  await expect.poll(() => envois).toBe(1)
})

test('trouver sa voiture : absent tant que le laveur ne l’a pas activé', async ({ page }) => {
  await fixture(page)
  await page.getByRole('radio', { name: /^Intérieur/ }).check()
  await expect(page.getByLabel('Type de véhicule').getByRole('button', { name: 'Citadine', exact: true })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Marque' })).toHaveCount(0)
})

test('trouver sa voiture : la marque et le modèle choisissent le type, et le modèle suit jusqu’aux coordonnées', async ({ page }) => {
  await fixture(page, '/dev/booking-preview?voiture=1')
  await page.getByRole('radio', { name: /^Intérieur/ }).check()
  const types = page.getByLabel('Type de véhicule')
  await expect(types.getByRole('button', { name: 'Citadine', exact: true })).toHaveAttribute('aria-pressed', 'false')
  await choisirVoiture(page, 'Marque', 'Renault')
  await choisirVoiture(page, 'Modèle', 'Clio V')
  await expect(types.getByRole('button', { name: 'Citadine', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText(/Type choisi : Citadine/)).toBeVisible()
  // Une autre voiture change le type.
  await choisirVoiture(page, 'Marque', 'Volkswagen')
  await choisirVoiture(page, 'Modèle', 'Golf')
  await expect(types.getByRole('button', { name: 'Berline', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await choisirVoiture(page, 'Marque', 'Renault')
  await choisirVoiture(page, 'Modèle', 'Clio V')
  await page.getByRole('checkbox', { name: /Shampoing/ }).check()
  await page.getByTestId('booking-continue').click()
  await chooseSlot(page)
  await page.getByTestId('booking-continue').click()
  await expect(page.getByLabel('Modèle du véhicule')).toHaveValue('Renault Clio V')
})

test('trouver sa voiture, ancienne page : absent par défaut, et choisit le type quand le laveur l’active', async ({ page }) => {
  await fixture(page)
  await page.goto('/dev/booking-preview?mode=custom')
  await page.getByRole('button', { name: /^Extérieur/ }).click()
  await expect(page.getByRole('combobox', { name: 'Marque' })).toHaveCount(0)
  await page.goto('/dev/booking-preview?mode=custom&voiture=1')
  await page.getByRole('button', { name: /^Extérieur/ }).click()
  await choisirVoiture(page, 'Marque', 'Renault')
  await choisirVoiture(page, 'Modèle', 'Clio V')
  await expect(page.locator('[data-testid="vehicle-count"][data-vehicle-type="citadine"]')).toHaveText('1')
  await expect(page.getByPlaceholder('Modèle du véhicule')).toHaveValue('Renault Clio V')
})

// Liste déroulante « Marque » / « Modèle » : on l’ouvre, puis on touche la ligne.
async function choisirVoiture(page: Page, liste: 'Marque' | 'Modèle', valeur: string) {
  await page.getByRole('combobox', { name: liste }).click()
  await page.getByRole('option', { name: valeur, exact: true }).click()
}
