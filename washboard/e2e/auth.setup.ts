import { CLE_ANNONCE_EQUIPE } from '../src/lib/ia/annonce'
import { test as setup, expect } from '@playwright/test'
import path from 'path'
import fs from 'fs'

const SESSION_FILE = path.join(__dirname, '.washer-session.json')

setup('authentification laveur', async ({ page }) => {
  const email    = process.env.TEST_WASHER_EMAIL
  const password = process.env.TEST_WASHER_PASSWORD

  if (!email || !password) {
    console.warn('⚠️  TEST_WASHER_EMAIL / TEST_WASHER_PASSWORD absents — session vide créée')
    fs.writeFileSync(SESSION_FILE, JSON.stringify({ cookies: [], origins: [] }))
    return
  }

  await page.goto('/login')
  await page.fill('input[type="email"]', email)
  await page.fill('input[type="password"]', password)
  await page.click('button[type="submit"]')
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
  await expect(page).toHaveURL(/\/dashboard/)
  // Présentation de Wash-E (ouvert à tous depuis le 2026-12-23) marquée vue : elle s'ouvre sinon par-dessus chaque page.
  await page.evaluate(() => localStorage.setItem('wb-wash-e-intro-vue', '1'))
  // Et pour l'annonce des devis en ligne (NouveauDevisV2, 2026-12-25).
  await page.evaluate(() => localStorage.setItem('wb_annonce_devis_fermee', '1'))
  // Et la présentation plein écran de « Mon équipe » (lib/ia/annonce.ts, 2026-12-28).
  await page.evaluate(cle => localStorage.setItem(cle, '1'), CLE_ANNONCE_EQUIPE)
  await page.context().storageState({ path: SESSION_FILE })
})
