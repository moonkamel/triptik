// Contrastes et accessibilité (axe), taille des textes, parcours entier au clavier.
import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { analyser, associer, lireCsv, preparerEnvoi } from '../../src/lib/import';
import { code, connecter, creerComptes, email, MDP, sql, vider } from '../aide';

let p: Page;
test.describe.configure({ mode: 'serial' });
test.beforeAll(async ({ browser }) => {
  await vider(); await creerComptes(); await sql("update public.environnement set decalage = make_interval(days => (date '2027-02-05' - (now() at time zone 'Europe/Paris')::date))");
  const t = await connecter('tarik'), s = (await sql('select id, date_rentree::text d from public.sessions where active'))[0], csv = lireCsv(readFileSync('exemple-tally.csv', 'utf8')), cr = (await sql('select id from public.creneaux order by debut limit 1'))[0].id;
  await t.rpc('importer', { p_session: s.id, p_lignes: preparerEnvoi(analyser(csv, associer(csv.entetes, {}), s.d, []), new Set()) });
  const cs = await sql("select id, version from public.candidats where etape = 'a_appeler' and telephone like '+336%' order by nom limit 6");
  for (const [i, c] of cs.entries()) { const r = await t.rpc('agir', { p_candidat: c.id, p_version: c.version, p_action: 'appel', p: i < 3 ? { resultat: 'disponible', creneau_id: cr } : { resultat: 'ne_repond_pas' }, p_cle: crypto.randomUUID() }); expect(r.error).toBeNull(); }
  for (const c of cs.slice(0, 2)) await t.rpc('enregistrer_evaluation', { p_candidat: c.id, p_version: 1, p: { presence: 'present', fr_po: 'a11' }, p_cle: crypto.randomUUID() });
  const e = await sql('select candidat_id, version from public.evaluations'); await t.rpc('placer', { p_candidat: e[0].candidat_id, p_version: e[0].version, p_decision: 'a11', p_motif: null }); await t.rpc('valider_comite', { p_session: s.id });
  p = await (await browser.newContext()).newPage(); await p.goto('/connexion');
});
async function controler(nom: string) {
  const r = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(r.violations.map((v) => `${nom} : ${v.id} : ${v.nodes.slice(0, 3).map((n) => `${n.target} ${n.any[0]?.message ?? ''}`).join(' | ')}`)).toEqual([]);
  const petits = await p.locator('body *').evaluateAll((l) => [...new Set(l.filter((x) => [...x.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && x.getClientRects().length && !x.closest('.contacts') && parseFloat(getComputedStyle(x).fontSize) < 16).map((x) => `${x.tagName}.${x.className} ${getComputedStyle(x).fontSize}`))]);
  expect(petits, `${nom} : textes de moins de 16 px`).toEqual([]);
}
test('connexion au clavier', async () => {
  await controler('connexion'); await p.getByLabel('Mail').focus(); await p.keyboard.type(email('tarik')); await p.keyboard.press('Tab'); await p.keyboard.type(MDP); await p.keyboard.press('Enter');
  await expect(p.getByLabel('Code à 6 chiffres')).toBeFocused(); await controler('code'); await p.keyboard.type(code('tarik')); await p.keyboard.press('Enter'); await expect(p.locator('table.contacts')).toBeVisible({ timeout: 15000 });
});
for (const [nom, url] of [['tableau', '/'], ['appel', '/appel'], ['import', '/import'], ['prescripteurs', '/prescripteurs'], ['evaluations', '/evaluations'], ['comite', '/comite'], ['resultats', '/resultats'], ['salesforce', '/salesforce'], ['bilan', '/bilan'], ...['session', 'creneaux', 'messages', 'relances', 'envoi', 'comptes', 'donnees', 'journal'].map((x) => [`reglages ${x}`, `/reglages#${x}`])]) test(`écran ${nom}`, async () => {
  await p.goto('about:blank'); await p.goto(url); await expect(p.locator('#contenu')).toBeVisible(); await p.waitForTimeout(400); await controler(nom);
  expect(await p.evaluate(() => document.documentElement.scrollWidth), 'largeur').toBeLessThanOrEqual(1366);
  if (nom === 'tableau') expect(await p.locator('table.contacts tbody tr').evaluateAll((l) => l.filter((x) => x.getBoundingClientRect().bottom <= innerHeight).length)).toBeGreaterThanOrEqual(10);
});
test('fiche, message et appel, sans souris', async () => {
  await p.goto('/'); await p.locator('button.nom').nth(5).focus(); await p.keyboard.press('Enter'); await expect(p.locator('dialog[open]')).toBeVisible(); await p.waitForTimeout(300); await controler('fiche'); await p.screenshot({ path: 'captures/21-fiche.png', animations: 'disabled' });
  await p.keyboard.press('Escape'); await expect(p.locator('dialog[open]')).toHaveCount(0); await expect(p.locator('button.nom').nth(5)).toBeFocused();
  await p.goto('/appel'); const b = p.getByRole('button', { name: 'Ne répond pas' }); await expect(b).toBeVisible();
  for (let i = 0; i < 40 && !(await b.evaluate((x) => x === document.activeElement)); i++) await p.keyboard.press('Tab');
  await expect(b).toBeFocused(); expect(await b.evaluate((x) => getComputedStyle(x).outlineStyle)).toBe('solid'); await p.keyboard.press('Enter'); await expect(p.locator('dialog[open]')).toBeVisible(); await p.waitForTimeout(300); await controler('message');
});
