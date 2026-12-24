import base from '../playwright.config';
// Refait les images du guide illustré, en français, avec l'application lancée en local.
export default { ...base, testDir: './navigateur', testMatch: 'guide.captures.ts', outputDir: '../test-results', use: { ...base.use, bypassCSP: true, actionTimeout: 8000, launchOptions: { args: ['--lang=fr-FR'], env: { ...process.env, LANGUAGE: 'fr_FR', LANG: 'fr_FR.UTF-8' } as Record<string, string> } } };
