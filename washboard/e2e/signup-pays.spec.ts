import { test, expect, type Page } from '@playwright/test'

// Inscription : le champ téléphone « indicatif + numéro ». Aucun appel à une base : la route d'inscription
// est interceptée, on lit seulement ce que la page envoie.

async function ouvrir(page: Page) {
  await page.route('**/api/auth/signup', async route => {
    await route.fulfill({ status: 400, json: { error: 'arrêt du test' } })
  })
  await page.goto('/signup')
  await expect(page.getByRole('button', { name: /^Indicatif :/ })).toBeVisible()
}

/** Ouvre la liste puis choisit le pays par son nom. */
async function choisirPays(page: Page, nom: string) {
  await page.getByRole('button', { name: /^Indicatif :/ }).click()
  await page.getByRole('option', { name: new RegExp(nom) }).click()
}

async function remplir(page: Page, numero: string) {
  await page.getByLabel('Nom de ton entreprise').fill('CleanCar')
  await page.getByLabel('Email').fill('toi@exemple.fr')
  await page.locator('#phone').fill(numero)
  await page.locator('#password').fill('motdepasse')
  await page.locator('#confirm').fill('motdepasse')
  await page.getByLabel(/J’ai lu et j’accepte/).check()
}

async function envoyer(page: Page) {
  const requete = page.waitForRequest(r => new URL(r.url()).pathname === '/api/auth/signup')
  await page.getByRole('button', { name: /Lancer mes \d+ jours gratuits/ }).last().click()
  return (await requete).postDataJSON()
}

test('la liste propose les pays ouverts et l’outre-mer, et l’exemple suit le pays', async ({ page }, testInfo) => {
  await ouvrir(page)
  await expect(page.getByRole('button', { name: /^Indicatif :/ })).toContainText('+33')
  await page.getByRole('button', { name: /^Indicatif :/ }).click()
  const options = page.getByRole('option')
  // Banc d'essai : France, Belgique, Suisse, Luxembourg ouverts, plus l'outre-mer (même plan que la France).
  // Ni le Québec, ni les territoires du Pacifique (fermés tant que NEXT_PUBLIC_PAYS_INSCRIPTION ne les nomme pas).
  await expect(options).toHaveCount(9)
  await expect(options.nth(0)).toContainText('France')
  await expect(options.nth(1)).toContainText('Belgique')
  await expect(options.nth(2)).toContainText('Suisse')
  await expect(options.nth(3)).toContainText('Luxembourg')
  await expect(page.getByRole('option', { name: /Guyane/ })).toBeVisible()
  await expect(page.getByRole('option', { name: /Québec|Polynésie/ })).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath('signup-pays-ouvert.png'), scale: 'css' })
  await options.nth(0).click()
  await expect(page.locator('#phone')).toHaveAttribute('placeholder', '06 12 34 56 78')
  await choisirPays(page, 'Belgique')
  await expect(page.locator('#phone')).toHaveAttribute('placeholder', '0470 12 34 56')
  await choisirPays(page, 'Suisse')
  await expect(page.locator('#phone')).toHaveAttribute('placeholder', '079 123 45 67')
  await page.screenshot({ path: testInfo.outputPath('signup-pays.png'), scale: 'css' })
})

test('Suisse : un 079… part en +41, pas en 07 français', async ({ page }) => {
  await ouvrir(page)
  await choisirPays(page, 'Suisse')
  await remplir(page, '079 123 45 67')
  expect((await envoyer(page)).phone).toBe('+41791234567')
})

test('Belgique : un 0470… part en +32', async ({ page }) => {
  await ouvrir(page)
  await choisirPays(page, 'Belgique')
  await remplir(page, '0470 12 34 56')
  expect((await envoyer(page)).phone).toBe('+32470123456')
})

test('France : le numéro reste en 10 chiffres', async ({ page }) => {
  await ouvrir(page)
  await remplir(page, '06 12 34 56 78')
  expect((await envoyer(page)).phone).toBe('0612345678')
})

test('Guyane : un numéro d’outre-mer reste en 10 chiffres', async ({ page }) => {
  await ouvrir(page)
  await choisirPays(page, 'Guyane')
  await remplir(page, '0694 12 34 56')
  expect((await envoyer(page)).phone).toBe('0694123456')
})

test('Luxembourg : un 621… part en +352, sans zéro de tête', async ({ page }) => {
  await ouvrir(page)
  await choisirPays(page, 'Luxembourg')
  await expect(page.locator('#phone')).toHaveAttribute('placeholder', '621 123 456')
  await remplir(page, '621 123 456')
  expect((await envoyer(page)).phone).toBe('+352621123456')
})

test('un numéro complet collé avec son indicatif bascule le pays', async ({ page }) => {
  await ouvrir(page)
  await remplir(page, '+32 470 12 34 56')
  await expect(page.getByRole('button', { name: /^Indicatif : Belgique/ })).toBeVisible()
  await expect(page.locator('#phone')).toHaveValue('0470 12 34 56')
  expect((await envoyer(page)).phone).toBe('+32470123456')
})

test('un numéro invalide est refusé avant l’envoi, sans jamais parler de +33', async ({ page }) => {
  await ouvrir(page)
  await choisirPays(page, 'Suisse')
  await remplir(page, '12')
  await page.getByRole('button', { name: /Lancer mes \d+ jours gratuits/ }).last().click()
  await expect(page.getByText('Indique ton numéro de mobile')).toBeVisible()
  await expect(page.getByText('+33…')).toHaveCount(0)
})

test('une erreur de saisie apparaît à la sortie de la case, avec l’exemple du pays', async ({ page }) => {
  await ouvrir(page)
  await choisirPays(page, 'Suisse')
  await page.locator('#phone').fill('079 12')
  await expect(page.locator('[role="alert"][id$="-erreur"]')).toHaveCount(0)
  await page.locator('#phone').blur()
  await expect(page.locator('[role="alert"][id$="-erreur"]')).toContainText('Indique un numéro valide (ex. 079 123 45 67).')
})

test('un indicatif non pris en charge est signalé tout de suite', async ({ page }) => {
  await ouvrir(page)
  await page.locator('#phone').fill('+44 7911 123456')
  await expect(page.locator('[role="alert"][id$="-erreur"]')).toContainText('Cet indicatif n’est pas pris en charge.')
})
