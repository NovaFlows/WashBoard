import { test, expect, type Page } from '@playwright/test'

// Champ téléphone « indicatif + numéro » : la page de réservation publique (banc d'essai, données fictives)
// et le tableau de bord (`/demo`, écritures bloquées). Aucun appel à une base, aucune réservation réelle.

async function fixture(page: Page, chemin = '/dev/booking-preview') {
  await page.clock.setFixedTime(new Date('2026-10-03T10:00:00+02:00'))
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url())
    let body: unknown = {}
    if (url.pathname === '/api/zone/check') body = { allowed: true }
    if (url.pathname === '/api/places/autocomplete') body = { suggestions: [] }
    if (url.pathname === '/api/travel-fee') body = { fee: 10 }
    if (url.pathname === '/api/slots/smart') body = { infaisables: [], avantageux: [], discountType: 'fixed', discountValue: 10 }
    if (url.pathname === '/api/bookings') body = { data: { id: '00000000-0000-4000-8000-000000000099', booked_price: 75 } }
    await route.fulfill({ json: body })
  })
  await page.goto(chemin)
  await expect(page.getByRole('heading', { name: 'Que faut-il laver ?' })).toBeVisible()
}

/** Jusqu'à l'écran « Vos coordonnées » du parcours par défaut. */
async function versLesCoordonnees(page: Page) {
  await page.getByRole('radio', { name: /^Intérieur/ }).check()
  await page.getByLabel('Type de véhicule').getByRole('button', { name: 'Citadine', exact: true }).click()
  await page.getByTestId('booking-continue').click()
  await page.getByLabel('Adresse du lavage').fill('12 rue Mercière, 69002 Lyon')
  await page.getByRole('button', { name: /dimanche 4 octobre/i }).click()
  await page.getByRole('button', { name: /^10 h/ }).first().click()
  await expect(page.getByTestId('booking-continue')).toBeEnabled()
  await page.getByTestId('booking-continue').click()
  await expect(page.getByRole('heading', { name: 'Vos coordonnées' })).toBeVisible()
  await page.getByLabel('Nom et prénom').fill('Client Démo')
  await page.getByLabel(/Email pour/).fill('client@example.test')
  await page.getByLabel('Modèle du véhicule').fill('Peugeot 208 grise')
}

const tel = (page: Page) => page.getByRole('textbox', { name: 'Téléphone', exact: true })
// Le Next.js route announcer porte aussi role="alert" : on cible l'erreur du champ.
const alerte = (page: Page) => page.locator('[role="alert"][id$="-erreur"]')
const indicatif = (page: Page) => page.getByRole('button', { name: /^Indicatif :/ })

test.describe('page de réservation, sur téléphone', () => {
  test('frappe, regroupement à la sortie, et valeur envoyée inchangée (10 chiffres)', async ({ page }) => {
    await fixture(page)
    await versLesCoordonnees(page)
    await expect(indicatif(page)).toContainText('+33')
    await expect(tel(page)).toHaveAttribute('placeholder', '06 12 34 56 78')
    await expect(tel(page)).toHaveAttribute('autocomplete', 'tel-national')
    await tel(page).fill('0612345678')
    // Aucun regroupement ni erreur pendant la frappe ; à la sortie, regroupé.
    await expect(tel(page)).toHaveValue('0612345678')
    await expect(alerte(page)).toHaveCount(0)
    await tel(page).blur()
    await expect(tel(page)).toHaveValue('06 12 34 56 78')
    await expect(page.getByTestId('booking-continue')).toBeEnabled()
    await page.getByTestId('booking-continue').click() // récapitulatif : le numéro avec son indicatif
    await expect(page.getByText('06 12 34 56 78')).toBeVisible()
    const requete = page.waitForRequest(r => new URL(r.url()).pathname === '/api/bookings' && r.method() === 'POST')
    await page.getByTestId('booking-continue').click()
    expect((await requete).postDataJSON().client_phone).toBe('0612345678')
  })

  test('un numéro complet collé avec +32 bascule sur la Belgique et part en +32…', async ({ page }) => {
    await fixture(page)
    await versLesCoordonnees(page)
    await tel(page).fill('+32 470 12 34 56')
    await expect(indicatif(page)).toContainText('+32')
    await expect(indicatif(page)).toHaveAccessibleName(/Belgique, plus 3 2/)
    await expect(tel(page)).toHaveValue('0470 12 34 56')
    await page.getByTestId('booking-continue').click()
    const requete = page.waitForRequest(r => new URL(r.url()).pathname === '/api/bookings' && r.method() === 'POST')
    await page.getByTestId('booking-continue').click()
    expect((await requete).postDataJSON().client_phone).toBe('+32470123456')
  })

  test('le laveur de Polynésie : indicatif +689 d’emblée, lien « Numéro français ? » sur un 06', async ({ page }) => {
    await fixture(page, '/dev/booking-preview?indicatif=PF')
    await versLesCoordonnees(page)
    await expect(indicatif(page)).toContainText('+689')
    await expect(tel(page)).toHaveAttribute('placeholder', '87 12 34 56')
    await tel(page).fill('06 12 34 56 78')
    await expect(alerte(page)).toContainText('Indiquez un numéro valide (ex. 87 12 34 56).')
    await expect(alerte(page)).not.toContainText('+33')
    await expect(tel(page)).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByTestId('booking-continue')).toBeDisabled()
    await page.getByRole('button', { name: 'Numéro français ? Choisir l’indicatif France' }).click()
    await expect(indicatif(page)).toContainText('+33')
    await expect(alerte(page)).toHaveCount(0)
    await expect(page.getByTestId('booking-continue')).toBeEnabled()
  })

  test('la liste est une feuille du bas : recherche, choix, Échap et fond', async ({ page }) => {
    await fixture(page)
    await versLesCoordonnees(page)
    await indicatif(page).click()
    const liste = page.getByRole('dialog', { name: 'Indicatif du pays' })
    await expect(liste).toBeVisible()
    await expect(liste.getByRole('option')).toHaveCount(15)
    await expect(liste.getByText('Nos pays')).toBeVisible()
    // Pas de focus automatique sur la recherche : le clavier couvrirait la liste.
    await expect(liste.getByRole('combobox')).not.toBeFocused()
    await liste.getByRole('combobox').fill('tahiti')
    await expect(liste.getByRole('option')).toHaveCount(1)
    await liste.getByRole('combobox').fill('zzz')
    await expect(liste).toContainText('Aucun pays trouvé.')
    await liste.getByRole('combobox').fill('59')
    await expect(liste.getByRole('option')).toHaveCount(3)
    await page.keyboard.press('Escape')
    await expect(liste).toHaveCount(0)
    await expect(indicatif(page)).toBeFocused()
    await indicatif(page).click()
    await page.getByRole('dialog', { name: 'Indicatif du pays' }).getByRole('button', { name: 'Fermer la liste' }).click()
    await expect(page.getByRole('dialog', { name: 'Indicatif du pays' })).toHaveCount(0)
    await indicatif(page).click()
    await page.getByRole('option', { name: /Nouvelle-Calédonie/ }).click()
    await expect(indicatif(page)).toContainText('+687')
    await expect(tel(page)).toHaveAttribute('placeholder', '75 12 34')
    // Aucun débordement horizontal.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  test('un indicatif non pris en charge est signalé tout de suite et bloque la réservation', async ({ page }) => {
    await fixture(page)
    await versLesCoordonnees(page)
    await tel(page).fill('+44 7911 123456')
    await expect(alerte(page)).toContainText('Cet indicatif n’est pas pris en charge.')
    await expect(page.getByTestId('booking-continue')).toBeDisabled()
  })
})

test.describe('sur ordinateur', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false })

  test('la liste est une fenêtre ancrée au champ, recherche active, clavier complet', async ({ page }) => {
    await fixture(page)
    await versLesCoordonnees(page)
    await indicatif(page).click()
    const liste = page.getByRole('dialog', { name: 'Indicatif du pays' })
    await expect(liste).toBeVisible()
    await expect(liste.getByRole('combobox')).toBeFocused()
    const boite = await liste.boundingBox()
    const bouton = await indicatif(page).boundingBox()
    expect(boite!.width).toBeLessThanOrEqual(341)
    expect(boite!.height).toBeLessThanOrEqual(361)
    expect(Math.abs(boite!.x - bouton!.x)).toBeLessThan(30)
    // Pas de titre de feuille sur ordinateur.
    await expect(liste.getByText('Indicatif du pays', { exact: true })).toHaveCount(0)
    await liste.getByRole('combobox').fill('suisse')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(liste).toHaveCount(0)
    await expect(indicatif(page)).toContainText('+41')
    await indicatif(page).click()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Indicatif du pays' })).toHaveCount(0)
  })
})

test.describe('tableau de bord (démo, écritures bloquées)', () => {
  test('Échap ferme la liste des indicatifs sans fermer la feuille « Nouveau rendez-vous »', async ({ page }) => {
    await page.goto('/demo')
    // L'annonce du lien court (2026-12-15) s'ouvre par-dessus le tableau de bord : on la referme.
    const annonce = page.getByRole('dialog', { name: /lien de réservation est plus court/ })
    if (await annonce.waitFor({ timeout: 8_000 }).then(() => true, () => false)) await annonce.getByRole('button', { name: 'Fermer' }).click()
    await page.getByRole('button', { name: 'Agenda', exact: true }).first().click()
    await page.locator('button[aria-label^="Ajouter un rendez-vous"]').click()
    await page.getByRole('button', { name: /^Nouveau rendez-vous/ }).click()
    const feuille = page.getByRole('dialog', { name: 'Nouveau rendez-vous' })
    await expect(feuille).toBeVisible()
    await feuille.getByRole('button', { name: /^Indicatif :/ }).click()
    await expect(page.getByRole('dialog', { name: 'Indicatif du pays' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Indicatif du pays' })).toHaveCount(0)
    await expect(feuille).toBeVisible()
    // Un second Échap, liste fermée, ferme bien la feuille.
    await page.keyboard.press('Escape')
    await expect(feuille).toHaveCount(0)
  })
})
