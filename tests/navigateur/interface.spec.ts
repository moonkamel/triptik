// Nouvelle interface : les huit fonctions, au clavier et à la souris, thèmes clair et sombre. Données fictives uniquement.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { analyser, associer, lireCsv, preparerEnvoi } from '../../src/lib/import';
import { connecter, creerComptes, sql, vider } from '../aide';
import { entrer, verifier } from './outils';

test.describe.configure({ mode: 'serial' });
const capture = (p: Page, n: string, fullPage = false) => p.screenshot({ path: `captures/${n}.png`, animations: 'disabled', fullPage });
const large = async (p: Page, nom: string) => expect(await p.evaluate(() => document.documentElement.scrollWidth), `${nom} : largeur`).toBeLessThanOrEqual(p.viewportSize()!.width);
const GENS = [['Awa', 'Modèle'], ['Bilal', 'Fictif'], ['Dalia', 'Exemple'], ['Emil', 'Témoin'], ['Farah', 'Essai'], ['Goran', 'Maquette']], id: Record<string, string> = {};
let j: Page; const adresses: string[] = [], ids: string[] = [];
const carte = () => j.locator('.carte-focus'), toast = (t: string | RegExp) => expect(j.locator('.toast')).toContainText(t), evts = (nom: string) => sql("select type, fait, texte, to_char(quand at time zone 'Europe/Paris', 'YYYY-MM-DD HH24:MI') q from public.suivi_evenements where dossier_id = $1 order by quand", [id[nom]]);
const annuler = () => j.locator('.toast').getByRole('button', { name: 'Annuler' }).click();

test.beforeAll(async ({ browser }) => {
  await vider(); await creerComptes(); await sql("update public.environnement set decalage = make_interval(days => (date '2027-03-10' - (now() at time zone 'Europe/Paris')::date))");
  const t = await connecter('tarik'), s = (await sql('select id, date_rentree::text d from public.sessions where active'))[0], csv = lireCsv(readFileSync('exemple-tally.csv', 'utf8'));
  await t.rpc('importer', { p_session: s.id, p_lignes: preparerEnvoi(analyser(csv, associer(csv.entetes, {}), s.d, []), new Set()) });
  const g = (await sql('select id from public.suivi_groupes order by ordre desc'))[0].id;
  for (const [i, [p, n]] of GENS.entries()) id[p] = (await sql("insert into public.suivi_dossiers (groupe_id, prenom, nom, telephone, informe_le, dernier_contact) values ($1,$2,$3,$4,'2027-01-05','2027-03-01') returning id", [g, p, n, `+3363998001${i}`]))[0].id;
  ids.push(...Object.values(id));
  const dem = (q: string, code: string, titre: string, x: object = {}) => sql('insert into public.suivi_demarches (dossier_id, code, titre, etat, echeance, deposee_le, fait) values ($1,$2,$3,$4,$5,$6,$7)', [id[q], code, titre, ...Object.values({ etat: 'a_preparer', echeance: null, deposee: null, fait: '[]', ...x })]);
  await dem('Awa', 'logement-social', 'Demande de logement social', { echeance: '2027-03-08', fait: '["e0"]' }); await dem('Awa', 'c2s', 'Complémentaire santé solidaire', { fait: '["p0"]' }); await dem('Dalia', 'c2s', 'Complémentaire santé solidaire', { etat: 'deposee', echeance: '2027-03-09', deposee: '2027-01-08' });
  const rdv = (q: string, quand: string, texte = '') => sql("insert into public.suivi_evenements (dossier_id, type, quand, texte, fait) values ($1,'rdv',($2)::timestamp at time zone 'Europe/Paris',$3,false)", [id[q], quand, texte]);
  await rdv('Bilal', '2027-03-09 10:00', 'Point sur le titre de séjour'); await rdv('Awa', '2027-03-11 14:30', 'Logement'); await rdv('Farah', '2027-03-12 09:00');
  await sql("insert into public.suivi_evenements (dossier_id, type, quand, texte, fait) values ($1,'appel','2027-03-01 09:00Z','Attend son avis d’imposition',true)", [id.Awa]); await sql("update public.suivi_dossiers set dernier_contact = '2027-02-08' where id = $1", [id.Goran]);
  j = await entrer(browser, 'justine'); j.on('request', (r) => { if (r.url().startsWith('http://localhost:3000')) adresses.push(r.url()); });
});

test('I1. une carte à la fois : fait, plus tard, annuler', async () => {
  await j.goto('/suivi'); await expect(carte()).toContainText('Demande de logement social'); await expect(j.locator('.pile-jauge')).toContainText('0 sur 4'); await verifier(j, 'journée'); await large(j, 'journée'); await capture(j, '32-interface-journee');
  await carte().getByRole('button', { name: 'Plus tard' }).click(); await expect(carte()).toContainText('réponse à relancer');
  await carte().getByRole('button', { name: "J'ai relancé" }).dblclick(); await toast('Prochain rappel le 25/03/2027'); await expect(carte()).toContainText('a-t-il eu lieu'); await expect(j.locator('.pile-jauge')).toContainText('1 sur 4');
  const x = async () => (await sql('select echeance::text e, note from public.suivi_demarches where dossier_id = $1', [id.Dalia]))[0]; expect(await x()).toEqual({ e: '2027-03-25', note: 'Relancé le 10/03/2027.' });
  await annuler(); await toast('Action annulée'); expect(await x()).toEqual({ e: '2027-03-09', note: '' }); await expect(j.locator('.pile-jauge')).toContainText('0 sur 4');
  await carte().getByRole('button', { name: "J'ai relancé" }).click(); await expect(carte()).toContainText('a-t-il eu lieu'); await carte().getByRole('button', { name: 'Oui, il a eu lieu' }).click(); await expect(carte()).toContainText('Prendre des nouvelles');
  expect((await evts('Bilal'))[0].fait).toBe(true); expect((await sql('select dernier_contact::text d from public.suivi_dossiers where id = $1', [id.Bilal]))[0].d).toBe('2027-03-09');
});
test('I2. prendre des nouvelles : message à relire, rien ne part seul', async () => {
  await carte().getByRole('button', { name: 'Écrire' }).click(); const b = j.locator('dialog[open]'); await expect(b.getByRole('textbox', { name: 'Message à relire' })).toHaveValue(/^Bonjour Goran, .*Justine, Emmaüs Connect$/); await verifier(j, 'prévenir');
  expect(await evts('Goran')).toEqual([]); await b.getByRole('button', { name: 'Oui, envoyé' }).dblclick(); await expect(b).toHaveCount(0); expect(await evts('Goran')).toHaveLength(1); await expect(carte()).toContainText('Demande de logement social'); await expect(j.locator('.pile-jauge')).toContainText('3 sur 4');
});
test('I3. la barre : chercher et noter en une phrase, sans souris', async () => {
  await j.locator('.toast').getByRole('button', { name: 'Fermer' }).click();
  await j.keyboard.press('Control+k'); const b = j.locator('dialog.barre'), c = b.getByRole('combobox'); await expect(c).toBeFocused(); await verifier(j, 'barre');
  await c.fill('rdv dalia'); await expect(b.locator('.barre-note')).toContainText('Quel jour ?'); await expect(b.getByRole('option', { name: /Enregistrer/ })).toHaveCount(0);
  await c.fill('rdv dalia jeudi 14h30 budget'); await expect(b.locator('.barre-note')).toContainText('jeudi 11 mars'); await expect(b.getByRole('option').first()).toContainText('Enregistrer : rendez-vous avec Dalia Exemple'); await verifier(j, 'barre remplie'); await capture(j, '33-interface-barre');
  await j.keyboard.press('Enter'); await j.keyboard.press('Enter').catch(() => {}); await toast('Rendez-vous noté : Dalia Exemple'); expect(await evts('Dalia')).toEqual([{ type: 'rdv', fait: false, texte: 'Budget', q: '2027-03-11 14:30' }]);
  await annuler(); await toast('Action annulée'); expect(await evts('Dalia')).toEqual([]);
  await j.keyboard.press('Control+k'); await c.fill('appel dalia, son numéro est 2 85 05 59 512 123 45'); await expect(b.locator('.barre-note')).toContainText('sécurité sociale'); await expect(b.getByRole('option', { name: /Enregistrer/ })).toHaveCount(0);
  await c.fill('appel dalia, tout va bien'); await j.keyboard.press('Enter'); await toast('Appel noté'); expect((await evts('Dalia'))[0]).toMatchObject({ type: 'appel', fait: true, texte: 'Tout va bien' });
  await j.keyboard.press('Control+k'); await c.fill('farah'); await j.keyboard.press('Enter'); await expect(j.getByRole('heading', { name: 'Farah Essai' })).toBeVisible();
  await j.keyboard.press('Control+k'); await c.fill('salesf'); await j.keyboard.press('ArrowDown'); await j.keyboard.press('ArrowUp'); await j.keyboard.press('Enter'); await expect(j).toHaveURL(/salesforce/); await j.keyboard.press('Control+k'); await j.keyboard.press('Escape'); await expect(b).toBeHidden();
});
test('I4. dossier en étapes et rendez-vous préparé', async () => {
  await j.goto(`/suivi/dossier#${id.Awa}`); const s = j.locator('.suite'); await expect(s).toContainText('Demande de logement social'); await expect(s).toContainText('jeudi 11 mars à 14h30');
  const fait = async () => (await sql("select fait from public.suivi_demarches where dossier_id = $1 and code = 'logement-social'", [id.Awa]))[0].fait, avant = await s.locator('strong').textContent();
  await s.getByRole('button', { name: "C'est fait" }).click(); await toast('Étape terminée'); expect(await fait()).toEqual(['e0', 'e1']); await expect(s.locator('strong')).not.toHaveText(avant!); await annuler(); await expect(s.locator('strong')).toHaveText(avant!); expect(await fait()).toEqual(['e0']);
  await j.locator('.demarche-tete').first().click(); await j.waitForTimeout(300); await verifier(j, 'étapes'); await large(j, 'dossier'); await j.evaluate(() => scrollTo(0, 0)); await capture(j, '34-interface-dossier', true);
  await s.getByRole('button', { name: 'Préparer le rendez-vous' }).click(); const b = j.locator('dialog[open]'); await expect(b).toContainText('Attend son avis d’imposition'); await expect(b).toContainText('Formulaires'); await j.waitForTimeout(250); await verifier(j, 'préparation'); await capture(j, '35-interface-preparation');
  const p = b.locator('.papiers button').first(), nom = await p.textContent(); await p.click(); await toast('Papier reçu'); await expect(b.locator('.papiers').first().getByRole('button', { name: nom!, exact: true })).toHaveCount(0);
});
test('I5. feuille de route : ni note, ni nom de famille', async () => {
  await j.locator('dialog[open]').getByRole('button', { name: 'Feuille de route' }).click(); const b = j.locator('dialog[open]'), r = b.locator('.route'); await expect(r).toContainText('Bonjour Awa'); await expect(r).toContainText('jeudi 11 mars à 14h30'); await expect(r).toContainText('Papiers à apporter'); await expect(r).not.toContainText(/Modèle|imposition demandé|Logement$/); await verifier(j, 'feuille'); await capture(j, '36-interface-feuille');
  await j.emulateMedia({ media: 'print' }); await expect(j.locator('.papier-route')).toBeVisible(); await expect(j.locator('.outil')).toBeHidden(); const pdf = (await j.pdf({ format: 'A4' })).toString('latin1'); expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1); await j.emulateMedia({ media: 'screen' });
  await j.keyboard.press('Escape'); await j.keyboard.press('Escape'); await expect(j.locator('dialog[open]')).toHaveCount(0);
});
test('I6. semaine : glisser, flèches, prévenir, remettre, agenda', async () => {
  await j.getByRole('link', { name: 'Ma semaine' }).click(); const jour = (n: string) => j.locator('.jour', { hasText: n }), q = async () => (await evts('Awa')).find((e) => e.type === 'rdv')!.q; await expect(jour('jeudi 11 mars')).toContainText('Awa Modèle'); await verifier(j, 'semaine'); await large(j, 'semaine'); await capture(j, '37-interface-semaine');
  await jour('jeudi 11 mars').locator('.rdv').dragTo(jour('vendredi 12 mars')); const b = j.locator('dialog[open]'); await expect(b.getByRole('textbox', { name: 'Message à relire' })).toHaveValue(/vendredi 12 mars à 14h30/); expect(await q()).toBe('2027-03-12 14:30'); await j.waitForTimeout(250); await capture(j, '38-interface-prevenir');
  await b.getByRole('button', { name: 'Remettre à sa place' }).click(); await toast('remis à sa place'); expect(await q()).toBe('2027-03-11 14:30');
  await jour('mercredi 10 mars').scrollIntoViewIfNeeded(); await jour('jeudi 11 mars').locator('.rdv').dragTo(jour('lundi 8 mars')); await expect(b).toHaveCount(0); expect(await q()).toBe('2027-03-11 14:30');
  const f = jour('vendredi 12 mars').getByRole('button', { name: /Reculer Farah Essai au lundi 15 mars/ }); await f.focus(); await j.keyboard.press('Enter'); await expect(b).toContainText('Prévenir Farah Essai'); await b.getByRole('button', { name: 'Oui, envoyé' }).click(); await expect(b).toHaveCount(0); await expect(jour('lundi 15 mars')).toContainText('Farah Essai');
  expect(await evts('Farah')).toEqual([expect.objectContaining({ type: 'message', texte: 'Nouvelle date de rendez-vous : lundi 15 mars à 9h' }), expect.objectContaining({ type: 'rdv', fait: false, q: '2027-03-15 09:00' })]);
  const [d] = await Promise.all([j.waitForEvent('download'), j.getByRole('button', { name: 'Fichier agenda' }).click()]), ics = readFileSync(await d.path(), 'utf8'); expect(ics).toContain('SUMMARY:Rendez-vous Farah'); expect(ics).not.toMatch(/Essai|\+?33639/);
  await j.getByRole('button', { name: /Choisir une autre date pour Farah/ }).click(); await b.getByLabel('Nouvelle date').fill('2027-03-01'); await expect(b.getByRole('button', { name: 'Changer la date' })).toBeDisabled(); await b.getByLabel('Nouvelle date').fill('2027-04-02'); await b.getByRole('button', { name: 'Changer la date' }).click(); await expect(b.getByRole('textbox', { name: 'Message à relire' })).toHaveValue(/2 avril à 9h/); await b.getByRole('button', { name: 'Non' }).click();
});
test('I7. recrutement en colonnes : un geste par personne', async () => {
  await j.goto('/'); await j.getByRole('button', { name: 'Colonnes' }).click(); const v = (n: string) => j.locator('.voie', { has: j.getByRole('heading', { name: new RegExp(`^${n}`) }) }); await expect(v('À contacter').locator('.cand').first()).toBeVisible(); await verifier(j, 'colonnes'); await large(j, 'colonnes');
  const c = v('À contacter').locator('.cand', { hasText: 'Yonas Kidane' }); for (const x of await v('À contacter').locator('.cand').all()) expect(await x.locator('.geste').count()).toBeLessThanOrEqual(1);
  if (!(await c.count())) await v('À contacter').getByRole('button', { name: /Voir les/ }).click();
  await c.getByRole('button', { name: 'Appeler' }).click(); await expect(j.getByRole('heading', { name: 'Yonas Kidane' })).toBeVisible(); await j.getByRole('button', { name: 'Ne répond pas' }).click(); await j.locator('dialog[open]').getByRole('button', { name: 'Non', exact: true }).click();
  await j.goto('/'); await expect(v('En contact')).toContainText('Yonas Kidane'); await j.waitForTimeout(250); await capture(j, '39-interface-colonnes'); await expect(v('À contacter')).not.toContainText('Yonas Kidane'); await j.getByRole('button', { name: 'Liste' }).click(); await expect(j.locator('table.contacts')).toBeVisible();
});
test('I8. bilan financeurs : aucun nom, aucun petit nombre', async ({ browser }) => {
  for (const [i, q] of ['Awa', 'Bilal', 'Dalia', 'Emil', 'Farah'].entries()) await sql("insert into public.suivi_demarches (dossier_id, code, titre, etat, deposee_le, finie_le) values ($1,'rsa','RSA','finie','2027-02-01',$2)", [id[q], `2027-02-${10 + i}`]);
  const t = await entrer(browser, 'tarik'); await t.getByRole('link', { name: 'Suivi', exact: true }).click(); await expect(t.locator('.grands-chiffres')).toContainText('11'); await t.waitForTimeout(300); await verifier(t, 'chiffres'); await large(t, 'chiffres'); await capture(t, '40-interface-chiffres');
  await t.getByRole('button', { name: 'Rapport financeurs' }).click(); const z = t.locator('dialog[open]').getByRole('textbox', { name: 'Rapport' }); await expect(z).toHaveValue(/dépôt et la réponse : 11 jours/); const x = await z.inputValue(); expect(x).toMatch(/RSA : 5/); expect(x).toMatch(/Complémentaire santé solidaire : moins de 5/); expect(x).not.toMatch(/Awa|Modèle|Kidane|: [1-4]$/m); await verifier(t, 'rapport'); await capture(t, '41-interface-rapport');
  await t.keyboard.press('Escape'); await t.goto('/bilan'); await t.getByRole('button', { name: 'Rapport financeurs' }).click(); await expect(z).toHaveValue(/Recrutement/); await t.emulateMedia({ media: 'print' }); await expect(t.locator('.papier')).toBeVisible(); await expect(t.locator('.outil')).toBeHidden(); await t.context().close();
});
test('I9. thème sombre et téléphone : contrastes, largeur, menu', async () => {
  await j.emulateMedia({ colorScheme: 'dark' });
  for (const [n, u] of [['journee', '/suivi'], ['semaine', '/suivi/semaine'], ['personnes', '/suivi/personnes'], ['dossier', `/suivi/dossier#${id.Awa}`], ['demarches', '/suivi/demarches'], ['documents', '/suivi/documents'], ['annuaire', '/suivi/annuaire'], ['tableau', '/'], ['appel', '/appel'], ['prescripteurs', '/prescripteurs'], ['evaluations', '/evaluations'], ['comite', '/comite'], ['resultats', '/resultats'], ['salesforce', '/salesforce'], ['bilan', '/bilan'], ['import', '/import']]) { await j.goto('about:blank'); await j.goto(u); await expect(j.locator('h1').first()).toBeAttached(); await j.waitForTimeout(350); if (n === 'dossier') await j.locator('.demarche-tete').first().click(); await verifier(j, `sombre ${n}`); if (n === 'journee') await capture(j, '42-interface-sombre'); }
  await j.locator('body').press('Control+k'); await j.locator('dialog.barre').getByRole('combobox').fill('rdv awa jeudi 14h'); await verifier(j, 'sombre barre'); await j.keyboard.press('Escape');
  await j.emulateMedia({ colorScheme: 'light' }); await j.setViewportSize({ width: 390, height: 844 });
  for (const [n, u] of [['journee', '/suivi'], ['semaine', '/suivi/semaine'], ['dossier', `/suivi/dossier#${id.Awa}`], ['tableau', '/']]) { await j.goto('about:blank'); await j.goto(u); await expect(j.locator('h1').first()).toBeAttached(); await j.waitForTimeout(350); await large(j, n); await verifier(j, `téléphone ${n}`); if (n === 'journee') await capture(j, '43-interface-telephone'); if (n === 'semaine') await capture(j, '44-interface-telephone-semaine'); }
  await j.goto('/suivi'); await j.getByRole('button', { name: 'Plus', exact: true }).click(); await expect(j.getByRole('button', { name: 'Se déconnecter' })).toBeVisible(); await verifier(j, 'menu téléphone'); await capture(j, '45-interface-menu'); await j.getByRole('link', { name: 'Documents' }).click(); await expect(j).toHaveURL(/documents/); await expect(j.getByRole('button', { name: 'Se déconnecter' })).toBeHidden();
  for (const a of adresses) for (const i of ids) expect(a).not.toContain(i);
});
