import { defineConfig } from '@playwright/test';
// Un seul fil : les scénarios partagent la même base de test et la même date simulée.
export default defineConfig({ testDir: 'tests/navigateur', workers: 1, fullyParallel: false, timeout: 60000, expect: { timeout: 8000 },
  use: { baseURL: 'http://localhost:3000', viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2, locale: 'fr-FR', timezoneId: 'Europe/Paris' },
  webServer: { command: 'npx next start -p 3000', url: 'http://localhost:3000/connexion', reuseExistingServer: true } });
