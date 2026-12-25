// Lien de dépôt, du SMS au dossier. Données et papiers fictifs uniquement.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { creerComptes, sql, vider } from '../aide';
import { entrer, verifier } from './outils';

test.describe.configure({ mode: 'serial' });
let j: Page, m: Page, lien = ''; const adresses: string[] = [];
const b = () => j.locator('dialog[open]').last(), n = async () => Number((await sql('select count(*) n from public.suivi_documents'))[0].n);
const large = async (p: Page) => expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(p.viewportSize()!.width);
/** Une photo fictive, avec un faux lieu de prise de vue caché dedans. */
const photo = () => { const o = readFileSync('docs/presentation-images/journee.jpg'), x = Buffer.from('Exif\0\0GPS-LIEU-SECRET'), t = Buffer.alloc(4); t.writeUInt16BE(0xffe1); t.writeUInt16BE(x.length + 2, 2); return { name: 'awa-modele-secret.jpg', mimeType: 'image/jpeg', buffer: Buffer.concat([o.subarray(0, 2), t, x, o.subarray(2)]) }; };
const choisir = (t: string, f: { name: string; mimeType: string; buffer: Buffer }) => m.getByLabel(`Choisir : ${t}`).setInputFiles(f);
const creer = async () => { await b().getByRole('button', { name: 'Créer le lien' }).click(); const z = b().getByRole('textbox', { name: 'Message à relire' }); await expect(z).toHaveValue(/\/depot#[\w-]{43}/); return (await z.inputValue()).match(/https?:\S+#[\w-]{43}/)![0]; };

test.beforeAll(async ({ browser }) => {
  await vider(); await creerComptes(); await sql("update public.environnement set decalage = make_interval(days => (date '2027-03-10' - (now() at time zone 'Europe/Paris')::date))");
  const g = (await sql('select id from public.suivi_groupes order by ordre desc limit 1'))[0].id, d = (await sql("insert into public.suivi_dossiers (groupe_id, prenom, nom, telephone, informe_le, dernier_contact) values ($1,'Awa','Modèle','+33639980001','2027-03-01','2027-03-05') returning id", [g]))[0].id;
  for (const [c, t] of [['c2s', 'Complémentaire santé solidaire'], ['energie', 'Chèque énergie'], ['france-travail', 'Inscription à France Travail']]) await sql('insert into public.suivi_demarches (dossier_id, code, titre) values ($1,$2,$3)', [d, c, t]);
  j = await entrer(browser, 'justine'); m = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); for (const p of [j, m]) p.on('request', (r) => adresses.push(r.url()));
});
test('L1. Justine choisit les papiers et prépare le message ; rien ne part seul', async () => {
  await j.goto('/suivi/personnes'); await j.getByRole('link', { name: /Modèle/ }).first().click(); await j.getByRole('button', { name: 'Envoyer un lien de dépôt' }).click(); await expect(b().getByRole('checkbox').first()).toBeChecked(); await expect(b().getByRole('checkbox', { name: 'Carte vitale' })).toHaveCount(0);
  await b().getByLabel('Autre papier').fill('2 85 05 59 512 123 45'); await expect(b().getByRole('button', { name: 'Ajouter' })).toBeDisabled(); await b().getByLabel('Autre papier').fill('Livret de famille'); await b().getByRole('button', { name: 'Ajouter' }).click(); await b().getByLabel('CV', { exact: true }).uncheck(); await verifier(j, 'lien');
  lien = await creer(); await verifier(j, 'message'); expect(await b().getByRole('textbox', { name: 'Message à relire' }).inputValue()).not.toMatch(/santé|impôt/i); await b().getByRole('button', { name: 'Oui, envoyé' }).click(); await expect(j.getByText(/Lien actif jusqu'au/)).toBeVisible();
  expect(JSON.stringify(await sql('select * from public.suivi_liens'))).not.toContain(lien.split('#')[1]);
});
test('L2. la personne envoie une photo et un PDF depuis son téléphone, sans compte', async () => {
  await m.goto(lien); await expect(m.locator('h1')).toHaveText('Envoyer vos papiers'); await expect(m.locator('body')).not.toContainText(/Awa|Modèle|Complémentaire/); await expect(m.getByText('Livret de famille')).toBeVisible(); await expect(m.getByRole('heading', { name: 'CV', exact: true })).toHaveCount(0);
  await verifier(m, 'dépôt'); await large(m); await m.screenshot({ path: 'captures/50-depot.png', animations: 'disabled' });
  await choisir('Livret de famille', photo()); const vue = m.getByAltText("Votre photo, avant l'envoi"); await expect(vue).toBeVisible(); await vue.scrollIntoViewIfNeeded(); await verifier(m, 'photo'); await m.screenshot({ path: 'captures/51-depot-photo.png', animations: 'disabled' }); await m.getByRole('button', { name: 'Envoyer', exact: true }).dblclick(); await expect(m.getByText('Envoyé', { exact: true })).toBeVisible(); expect(await n()).toBe(1);
  const d = await PDFDocument.create(); d.addPage(); await choisir('Avis d\'impôt ou de situation déclarative', { name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await d.save()) }); await m.getByRole('button', { name: 'Envoyer', exact: true }).click(); await expect(m.getByText(/^2 sur/)).toBeVisible(); expect(await n()).toBe(2);
});
test('L3. fichiers refusés : faux PDF, texte, trop lourd', async () => {
  await choisir('Livret de famille', { name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('bonjour') }); await expect(m.getByRole('alert').filter({ hasText: 'photo ou un PDF' })).toBeVisible();
  await choisir('Livret de famille', { name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('<script>') }); await m.getByRole('button', { name: 'Envoyer', exact: true }).click(); await expect(m.getByRole('alert').filter({ hasText: 'photo ou un PDF' })).toBeVisible();
  await choisir('Livret de famille', { name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(5e6) }); await expect(m.getByRole('alert').filter({ hasText: 'trop lourd' })).toBeVisible(); expect(await n()).toBe(2);
});
test('L4. dans la base : chiffré, sans nom de fichier ni lieu de prise de vue', async () => {
  const l = await sql("select titre, position('\\xffd8ff'::bytea in contenu) j, position('%PDF'::bytea in contenu) p, position('GPS-LIEU'::bytea in contenu) g, to_jsonb(d) - 'contenu' t from public.suivi_documents d"); expect(l).toHaveLength(2); for (const k of l) { expect([k.j, k.p, k.g]).toEqual([0, 0, 0]); expect(JSON.stringify(k.t)).not.toContain('awa-modele'); }
});
test('L5. les papiers sont dans le dossier : ouvrir, vérifier, la demande avance', async () => {
  await j.goto('/suivi'); await expect(j.locator('.carte-focus')).toContainText('2 papiers reçus'); await verifier(j, 'journée'); await j.goto('/suivi/demandes'); await expect(j.locator('.demande', { hasText: 'Complémentaire' })).toContainText('1 à vérifier');
  await j.goto('/suivi/personnes'); await j.getByRole('link', { name: /Modèle/ }).first().click(); const l = j.getByRole('list', { name: 'Papiers reçus' }); await expect(l.locator('li')).toHaveCount(2); await verifier(j, 'dossier'); await large(j); await l.screenshot({ path: 'captures/52-papiers.png' });
  const [f] = await Promise.all([j.waitForEvent('download'), l.getByRole('button', { name: 'Télécharger' }).click()]); expect(f.suggestedFilename()).toBe('avis-d-impot-ou-de-situation-declarative.pdf'); expect((await PDFDocument.load(readFileSync(await f.path()))).getPageCount()).toBe(1);
  await l.getByRole('button', { name: 'Ouvrir' }).click(); await expect(b().getByRole('img', { name: /Papier reçu/ })).toBeVisible(); expect(await b().locator('img').evaluate(async (i: HTMLImageElement) => { await i.decode(); return i.naturalWidth; })).toBeGreaterThan(500); await verifier(j, 'papier'); await b().getByRole('button', { name: "C'est bon" }).click(); await expect(l.getByText('Vérifié', { exact: true })).toHaveCount(1);
  await l.locator('li', { hasText: 'impôt' }).getByRole('button', { name: "C'est bon" }).click(); await expect(l.getByText('Vérifié', { exact: true })).toHaveCount(2); const x = await sql("select code, fait from public.suivi_demarches"); expect(x.find((k) => k.code === 'c2s')!.fait).toContain('p0');
});
test('L6. couper le lien ; en refaire un depuis une demande ; effacer un papier', async () => {
  await j.getByRole('button', { name: 'Couper le lien' }).click(); await expect(j.getByText('Lien coupé')).toBeVisible(); await m.reload(); await expect(m.locator('h1')).toHaveText('Ce lien ne marche plus'); await verifier(m, 'expiré');
  await j.goto('/suivi/demandes'); await j.locator('.demande', { hasText: 'Complémentaire' }).click(); await expect(j.getByRole('list', { name: 'Papiers reçus' }).locator('li')).toHaveCount(1); await j.getByRole('button', { name: 'Envoyer un lien de dépôt' }).click(); await expect(b().getByRole('checkbox')).toHaveCount(2); const l2 = await creer(); expect(l2).not.toBe(lien); await j.keyboard.press('Escape'); await m.goto('about:blank'); await m.goto(l2); await expect(m.locator('.envoi-papiers li')).toHaveCount(2);
  j.once('dialog', (d) => void d.accept()); await j.getByRole('button', { name: /^Effacer Avis/ }).click(); await expect(j.getByText('Papier effacé')).toBeVisible(); expect(await n()).toBe(1);
});
test('L7. les portes fermées : autre site, faux lien, sans compte, aucun jeton dans les adresses', async ({ request }) => {
  const u = new URL(lien).origin, d = (await sql('select id from public.suivi_documents'))[0].id; expect((await request.post(`${u}/api/depot`, { data: { jeton: 'a'.repeat(43) } })).status()).toBe(403); expect((await request.post(`${u}/api/depot`, { data: { jeton: 'a'.repeat(43) }, headers: { origin: 'https://pirate.test' } })).status()).toBe(403); expect((await request.post(`${u}/api/depot`, { data: { jeton: 'a'.repeat(43) }, headers: { origin: u } })).status()).toBe(404);
  expect((await request.post(`${u}/api/documents`, { data: { id: d }, headers: { origin: u } })).status()).toBe(401);
  for (const a of adresses) expect(a.split('#')[0]).not.toContain(lien.split('#')[1]);
  await m.emulateMedia({ colorScheme: 'dark' }); await verifier(m, 'dépôt sombre'); await large(m);
});
