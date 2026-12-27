import { test, expect } from '@playwright/test'

// Réservation affichée dans le site du laveur : prestation déjà cochée par l'adresse, et signal au site une fois la réservation enregistrée.
// Données fictives, aucun appel à une base.
test('prestation demandée par l’adresse, puis signal au site qui affiche la page', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-03T10:00:00+02:00'))
  await page.route('**/api/**', route => {
    const chemin = new URL(route.request().url()).pathname
    return route.fulfill({ json: chemin === '/api/zone/check' ? { allowed: true }
      : chemin === '/api/places/autocomplete' ? { suggestions: [] }
      : chemin === '/api/slots/smart' ? { infaisables: [], avantageux: [] }
      : chemin === '/api/bookings' ? { data: { id: 'reservation-1', booked_price: 45 } } : {} })
  })
  await page.route('**/site-du-laveur', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<body style="margin:0">
    <script>window.recus = []; addEventListener('message', e => { if (e.data?.type === 'washboard:reservation') recus.push(e.data.reservation) })</script>
    <iframe src="/dev/booking-preview?prestation=interieur" style="width:100%;height:100vh;border:0"></iframe></body>` }))
  await page.goto('/site-du-laveur')
  const cadre = page.frameLocator('iframe')
  await expect(cadre.getByRole('radio', { name: /^Intérieur/ })).toBeChecked()
  await cadre.getByLabel('Type de véhicule').getByRole('button', { name: 'Citadine', exact: true }).click()
  await cadre.getByTestId('booking-continue').click()
  await cadre.getByLabel('Adresse du lavage').fill('12 rue Mercière, 69002 Lyon')
  await cadre.getByRole('button', { name: /dimanche 4 octobre/i }).click()
  await cadre.getByRole('button', { name: /^10 h$/ }).click()
  await cadre.getByTestId('booking-continue').click()
  await cadre.getByLabel('Nom et prénom').fill('Client Démo')
  await cadre.getByRole('textbox', { name: 'Téléphone', exact: true }).fill('0612345678')
  await cadre.getByLabel(/Email pour/).fill('client@example.test')
  await cadre.getByLabel('Modèle du véhicule').fill('Peugeot 208 grise')
  await cadre.getByTestId('booking-continue').click() // vers le récapitulatif
  await cadre.getByTestId('booking-continue').click()
  await expect(cadre.getByRole('heading', { name: 'Réservation envoyée !' })).toBeVisible()
  const recus = await page.evaluate(() => (window as unknown as { recus: Record<string, unknown>[] }).recus)
  expect(recus).toEqual([{ id: 'reservation-1', prestation: 'Intérieur', debut: expect.stringContaining('2026-10-04'), montant: 45 }])
})

test('page personnalisée : la prestation demandée arrive cochée', async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ json: {} }))
  await page.goto('/dev/booking-preview?mode=custom&prestation=complet')
  await expect(page.locator('[data-testid=service-card][data-selected=true]')).toContainText('Complet')
})
