// Demandes : piloter, préparer, envoyer, suivre la réponse. Données fictives uniquement.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { creerComptes, sql, vider } from '../aide';
import { entrer, verifier } from './outils';

test.describe.configure({ mode: 'serial' });
let j: Page; const requetes: string[] = [], adresses: string[] = [], SECRETS = /Introuvable|1990-02-01|01021990|01\/02\/1990|Ville Inventée|Pays Fictif|Nation Fictive/;
const large = async (p: Page) => expect(await p.evaluate(() => document.documentElement.scrollWidth), 'largeur').toBeLessThanOrEqual(p.viewportSize()!.width);
const lire = async (c: string) => (await sql('select etat, echeance::text, deposee_le::text, note, fait from public.suivi_demarches where code = $1', [c]))[0];
const phase = (n: string) => j.getByRole('region', { name: n }), b = () => j.locator('dialog[open]').last();
const ouvrir = async (t: string | RegExp) => { await j.goto('/suivi/demandes'); await j.locator('.demande', { hasText: t }).click(); await expect(j.locator('.atelier h1')).toBeVisible(); };

test.beforeAll(async ({ browser }) => {
  await vider(); await creerComptes(); await sql("update public.environnement set decalage = make_interval(days => (date '2027-03-10' - (now() at time zone 'Europe/Paris')::date))");
  const g = (await sql('select id from public.suivi_groupes order by ordre desc limit 1'))[0].id;
  for (const [p, n, t] of [['Awa', 'Modèle', '+33639980001'], ['Bilal', 'Fictif', '+33639980002']]) await sql("insert into public.suivi_dossiers (groupe_id, prenom, nom, telephone, email, informe_le, dernier_contact) values ($1,$2,$3,$4,$5,'2027-03-01','2027-03-05')", [g, p, n, t, `${p.toLowerCase()}@exemple.test`]);
  const id = async (n: string) => (await sql('select id from public.suivi_dossiers where nom = $1', [n]))[0].id, a = await id('Modèle'), f = await id('Fictif');
  for (const [d, c, t, e, ech] of [[a, 'c2s', 'Complémentaire santé solidaire', 'a_preparer', null], [a, 'domiciliation', 'Domiciliation', 'a_preparer', '2027-03-20'], [f, 'rsa', 'RSA', 'deposee', '2027-03-01'], [f, 'titre-sejour', 'Titre de séjour', 'bloquee', null]]) await sql("insert into public.suivi_demarches (dossier_id, code, titre, etat, echeance, deposee_le) values ($1,$2,$3,$4,$5, case when $4 = 'deposee' then date '2027-02-01' end)", [d, c, t, e, ech]);
  j = await entrer(browser, 'justine'); j.on('request', (r) => { requetes.push(`${r.url()} ${r.postData() ?? ''}`); if (r.isNavigationRequest()) adresses.push(r.url()); });
});

test('D1. le tableau montre toutes les demandes, par ce qu’il reste à faire', async () => {
  await j.goto('/suivi'); await j.getByRole('link', { name: 'Demandes', exact: true }).click(); await expect(j.locator('h1')).toHaveText('Demandes'); await expect(j.getByText('4 en cours, dont 1 en retard')).toBeVisible();
  await expect(phase('À préparer').locator('.demande')).toHaveCount(2); await expect(phase('À préparer').locator('.demande').first()).toContainText('Domiciliation'); await expect(phase('Envoyées')).toContainText('9 jours de retard'); await expect(phase('Envoyées')).toContainText('Relancer'); await expect(phase('Bloquées')).toContainText('Bilal Fictif');
  await verifier(j, 'demandes'); await large(j); await j.screenshot({ path: 'captures/40-demandes.png', animations: 'disabled' });
  await j.getByRole('button', { name: 'En retard (1)' }).click(); await expect(j.locator('.demande')).toHaveCount(1); await j.getByRole('button', { name: 'En retard (1)' }).click();
  await j.getByLabel('Chercher une demande').fill('modele'); await expect(j.locator('.demande')).toHaveCount(2); await j.getByLabel('Chercher une demande').fill(''); await j.getByLabel('Thème').selectOption('sejour'); await expect(j.locator('.demande')).toHaveCount(1); await j.getByLabel('Thème').selectOption('');
});
test('D2. préparer : informations saisies une fois, papiers, documents préremplis', async () => {
  await ouvrir('Complémentaire santé'); await j.getByLabel('Civilité').selectOption('F'); await j.getByLabel('Date de naissance').fill('1990-02-01'); await j.getByLabel('Ville de naissance').fill('Ville Inventée'); await j.getByLabel('Pays de naissance').fill('Pays Fictif'); await j.getByLabel('Nationalité').fill('Nation Fictive'); await j.getByLabel('Numéro', { exact: true }).fill('12'); await j.getByLabel('Rue').fill('rue Introuvable'); await j.getByLabel('Code postal').fill('59100'); await j.getByLabel('Commune').fill('Roubaix'); await expect(j.getByText('Tout est rempli.')).toBeVisible();
  await j.waitForTimeout(300); await verifier(j, 'atelier'); await large(j); await j.screenshot({ path: 'captures/41-demande.png', animations: 'disabled', fullPage: true });
  await j.getByRole('button', { name: 'Demander les papiers manquants' }).click(); await expect(b().getByRole('textbox', { name: /Message/ })).toHaveValue(/il manque : avis d'impôt/); await expect(b().getByRole('textbox', { name: /Message/ })).not.toHaveValue(/santé/); await j.keyboard.press('Escape');
  const [f] = await Promise.all([j.waitForEvent('download'), j.getByRole('button', { name: 'Prérempli' }).click()]), form = (await PDFDocument.load(readFileSync(await f.path()))).getForm(); expect(form.getTextField('ADRESS').getText()).toBe('12 rue Introuvable'); await expect(j.getByRole('status').filter({ hasText: 'Téléchargé' })).toContainText('Relisez-le');
  await j.getByRole('button', { name: 'Tout est réuni' }).click(); await expect(j.locator('.tete-dossier')).toContainText('Prête à envoyer'); expect((await lire('c2s')).fait).toEqual(['p0', 'p1', 'p2']);
  await j.getByRole('button', { name: 'Relire' }).click(); const z = b().getByRole('textbox', { name: /Courrier/ }); await expect(z).toHaveValue(/12 rue Introuvable\n59100 Roubaix/); await expect(z).toHaveValue(/Formulaire « Complémentaire/); await expect(b().getByText('Tout est complété.')).toBeVisible(); await j.keyboard.press('Escape');
  const [t] = await Promise.all([j.waitForEvent('download'), j.getByRole('button', { name: /Tout imprimer/ }).click()]), pdf = await PDFDocument.load(readFileSync(await t.path())); expect(pdf.getPageCount()).toBe(7);
  await j.getByText('Copier les informations').click(); await j.getByRole('button', { name: 'Date de naissance' }).click(); expect(await j.evaluate(() => navigator.clipboard.readText())).toBe('01/02/1990');
});
test('D3. les informations suivent la personne d’une demande à l’autre, y compris sur un formulaire sans cases', async () => {
  await j.getByRole('link', { name: 'Toutes les demandes' }).click(); await expect(phase('Prêtes à envoyer')).toContainText('Complémentaire santé'); await j.locator('.demande', { hasText: 'Domiciliation' }).click(); await expect(j.getByLabel('Rue')).toHaveValue('rue Introuvable');
  const [f] = await Promise.all([j.waitForEvent('download'), j.getByRole('button', { name: 'Prérempli' }).click()]); expect((await PDFDocument.load(readFileSync(await f.path()))).getPageCount()).toBe(2); await expect(j.getByRole('status').filter({ hasText: 'Téléchargé' })).toContainText('Relisez-le');
  await j.getByRole('link', { name: 'Toutes les demandes' }).click(); await j.locator('.demande', { hasText: 'RSA' }).click(); await expect(j.getByLabel('Rue')).toHaveValue('');
});
test('D4. envoyer : le mail s’ouvre, une personne confirme, un double clic ne compte qu’une fois', async () => {
  await ouvrir('Complémentaire santé'); await j.getByRole('button', { name: 'Préparer le mail' }).click(); await b().getByLabel('Adresse mail du service').fill('service@exemple.test'); const h = await b().getByRole('link', { name: 'Ouvrir dans la messagerie' }).getAttribute('href'); expect(h).toMatch(/^mailto:service@exemple\.test\?subject=Demande/); expect(decodeURIComponent(h!)).toContain('avec son accord'); await verifier(j, 'mail'); await j.keyboard.press('Escape');
  const envoyer = j.getByRole('button', { name: 'Demande envoyée' }); await expect(envoyer).toBeDisabled(); await j.getByLabel('Comment').selectOption('par courrier'); await j.getByLabel('Référence du dossier').fill('2 85 05 59 512 123 45'); await expect(envoyer).toBeDisabled(); await j.getByLabel('Référence du dossier').fill('AB-12'); await expect(j.getByLabel('Me le rappeler le')).toHaveValue('2027-05-09'); await envoyer.dblclick();
  await expect(j.getByText('Envoi noté. Rappel le 09/05/2027')).toBeVisible(); expect(await lire('c2s')).toMatchObject({ etat: 'deposee', deposee_le: '2027-03-10', echeance: '2027-05-09', note: 'Envoyée le 10/03/2027, par courrier.\nRéférence : AB-12' });
  await expect(j.getByRole('button', { name: 'Enregistrer la note' })).toHaveCount(0); await j.waitForTimeout(300); await verifier(j, 'envoyée');
});
test('D5. la réponse : relance, refus sans motif, recours, accord', async () => {
  await j.getByRole('button', { name: 'Préparer une relance' }).click(); await expect(b().getByRole('textbox', { name: /Courrier/ })).toHaveValue(/déposé le 10\/03\/2027 ma demande : Complémentaire santé solidaire\. Référence : AB-12/); await j.keyboard.press('Escape');
  await j.getByRole('button', { name: 'Refusée' }).click(); await j.getByLabel(/Date limite du recours/).fill('2027-05-01'); await j.waitForTimeout(300); await verifier(j, 'refus'); await j.getByRole('button', { name: 'Noter le refus' }).click(); await expect(j.getByText('Demande refusée')).toBeVisible(); expect(await lire('c2s')).toMatchObject({ etat: 'bloquee', echeance: '2027-05-01' });
  await j.getByRole('button', { name: 'Préparer le recours' }).click(); await expect(b().getByRole('textbox', { name: /Courrier/ })).toHaveValue(/commission de recours amiable/); await j.keyboard.press('Escape'); await j.waitForTimeout(300); await verifier(j, 'recours');
  await j.getByLabel('Comment').selectOption('par courrier'); await j.getByRole('button', { name: 'Recours envoyé' }).click(); await expect.poll(async () => (await lire('c2s')).etat).toBe('deposee');
  await j.getByRole('button', { name: 'Accordée' }).click(); await expect.poll(async () => (await lire('c2s')).etat).toBe('finie'); await j.goto('/suivi/demandes'); await expect(j.getByText('Terminées ces 30 derniers jours (1)')).toBeVisible();
});
test('D6. nouvelle demande depuis le tableau, et lien depuis le dossier', async () => {
  await j.getByRole('button', { name: 'Nouvelle demande' }).click(); await b().getByLabel('Pour qui ?').selectOption({ label: 'Bilal Fictif' }); await b().getByLabel('Garantie Visale').check(); await b().getByRole('button', { name: 'Ajouter', exact: true }).click(); await expect(j.locator('.demande', { hasText: 'Garantie Visale' })).toBeVisible(); await expect(j.locator('dialog[open]')).toHaveCount(0);
  await ouvrir('Garantie Visale'); await expect(j.locator('.envoyer').getByRole('link', { name: /Visale/ })).toBeVisible(); await j.locator('.tete-dossier').getByRole('link', { name: 'Bilal Fictif' }).click(); await j.locator('.demarche', { hasText: 'Visale' }).locator('.demarche-tete').click(); await j.getByRole('link', { name: 'Préparer la demande' }).click(); await expect(j.locator('.atelier h1')).toHaveText('Garantie Visale');
});
test('D7. rien de personnel ne part : ni requête, ni adresse ; tout s’efface au rechargement', async () => {
  expect(requetes.join('\n')).not.toMatch(SECRETS); expect(requetes.some((r) => r.includes('{"numero":"12504"}'))).toBe(true); for (const a of adresses) expect(a).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
  await ouvrir('Domiciliation'); await expect(j.getByLabel('Rue')).toHaveValue(''); expect(await j.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toMatch(SECRETS);
});
test('D8. téléphone et mode sombre', async () => {
  await j.setViewportSize({ width: 390, height: 844 });
  for (const s of ['light', 'dark'] as const) { await j.emulateMedia({ colorScheme: s }); await j.goto('/suivi/demandes'); await expect(j.locator('.demande').first()).toBeVisible(); await verifier(j, `demandes ${s}`); await large(j); await j.screenshot({ path: `captures/42-demandes-${s}.png`, animations: 'disabled' }); await j.locator('.demande').first().click(); await expect(j.locator('.atelier h1')).toBeVisible(); await j.waitForTimeout(300); await verifier(j, `atelier ${s}`); await large(j); await j.screenshot({ path: `captures/43-demande-${s}.png`, animations: 'disabled', fullPage: true }); }
});
