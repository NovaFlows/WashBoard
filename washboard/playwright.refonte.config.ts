import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  testMatch: /(booking-refonte|plage-bloquee|lot-centres-prestations|plusieurs-prestations|signup-pays|champ-telephone)\.spec\.ts/,
  workers: 1,
  timeout: 60_000,
  // Français explicite : sans lui, la langue de la machine décide (l'interface suit le navigateur, lib/i18n/langues.ts).
  use: { baseURL: 'http://localhost:3017', ...devices['iPhone 13'], browserName: 'chromium', locale: 'fr-FR', trace: 'retain-on-failure' },
  webServer: {
    command: 'node node_modules/next/dist/bin/next dev --port 3017',
    env: { BOOKING_UI_PREVIEW: '1', NEXT_PUBLIC_PAYS_INSCRIPTION: 'FR,BE,CH,LU,QC' },
    url: 'http://localhost:3017/dev/booking-preview',
    reuseExistingServer: true,
    timeout: 180_000,
  },
})
