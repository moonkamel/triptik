// Google Agenda, avec un faux Google sur cet ordinateur. Données fictives uniquement.
import { expect, test, type Page } from '@playwright/test';
import { connecter, creerComptes, sql, vider } from '../aide';
import { googleSimule } from '../google-simule';
import { entrer, verifier } from './outils';

test.describe.configure({ mode: 'serial' });
const { g, ouvrir, fermer } = googleSimule(), id: Record<string, string> = {}, ev: Record<string, string> = {};
let j: Page; const court = (x: string) => x.replaceAll('-', ''), agenda = () => [...g.agendas.values()].at(-1)!, evt = (n: string) => agenda().get(court(ev[n]))!, vivants = () => [...agenda().values()].filter((e) => e.status !== 'cancelled');
const quand = async (n: string) => (await sql("select to_char(quand at time zone 'Europe/Paris', 'YYYY-MM-DD HH24:MI') q from public.suivi_evenements where id = $1", [ev[n]]))[0]?.q;
const ouvre = (p: Page) => p.getByRole('button', { name: /^Google Agenda/ }).click(), boite = () => j.locator('dialog.boite[open]');
const maj = async () => { await ouvre(j); const r = j.waitForResponse((x) => x.url().endsWith('/api/agenda') && x.request().postData()!.includes('synchroniser')); await boite().getByRole('button', { name: 'Mettre à jour' }).click(); await r; await expect(boite().getByRole('status')).toContainText('À jour'); await boite().getByRole('button', { name: 'Fermer' }).click(); };

test.beforeAll(async ({ browser }) => {
  await ouvrir(); await vider(); await creerComptes(); await sql("update public.environnement set decalage = make_interval(days => (date '2027-03-10' - (now() at time zone 'Europe/Paris')::date))");
  const gr = (await sql('select id from public.suivi_groupes order by ordre desc'))[0].id;
  for (const [p, n, q, fait] of [['Awa', 'Modèle', '2027-03-11 14:30', false], ['Bilal', 'Fictif', '2027-03-12 10:00', false], ['Dalia', 'Exemple', '2027-03-15 09:00', false], ['Emil', 'Témoin', '2027-01-05 09:00', true]] as const) {
    id[p] = (await sql("insert into public.suivi_dossiers (groupe_id, prenom, nom, telephone, informe_le) values ($1,$2,$3,'+33639980010','2027-01-05') returning id", [gr, p, n]))[0].id;
    ev[p] = (await sql("insert into public.suivi_evenements (dossier_id, type, quand, texte, fait) values ($1,'rdv',($2)::timestamp at time zone 'Europe/Paris','Titre de séjour',$3) returning id", [id[p], q, fait]))[0].id;
  }
  j = await entrer(browser, 'justine');
});
test.afterAll(fermer);

test('G1. refuser, oublier la case, puis relier', async () => {
  await j.goto('/suivi'); await ouvre(j); await expect(boite()).toContainText("le prénom, le jour et l'heure"); await verifier(j, 'relier'); await j.screenshot({ path: 'captures/46-agenda-relier.png', animations: 'disabled' });
  g.refuse = true; await boite().getByRole('button', { name: 'Relier mon agenda' }).click(); await expect(j.locator('.toast')).toContainText("pas donné l'accès"); expect(j.url()).not.toContain('agenda='); g.refuse = false;
  g.sansDroit = true; await ouvre(j); await boite().getByRole('button', { name: 'Relier mon agenda' }).click(); await expect(j.locator('.toast')).toContainText('cochez la case'); expect(g.revoques).toBe(1); g.sansDroit = false;
  await ouvre(j); await boite().getByRole('button', { name: 'Relier mon agenda' }).click(); await expect(j).toHaveURL(/suivi\/semaine$/); await expect(j.locator('.toast')).toContainText('Google Agenda est relié');
  expect(g.appels[0]).toBe('accord https://www.googleapis.com/auth/calendar.app.created offline');
  const cr = Number((await sql('select count(*) n from public.creneaux c join public.sessions s on s.id = c.session_id where s.active and c.debut >= public.maintenant() - interval \'30 days\''))[0].n);
  await expect.poll(() => g.agendas.size && vivants().length).toBe(3 + cr); expect(g.agendas.size).toBe(1);
});
test('G2. Google ne reçoit que le prénom et l’heure ; l’accès est chiffré', async () => {
  expect(evt('Awa')).toMatchObject({ summary: 'Rendez-vous Awa', visibility: 'private', start: { dateTime: '2027-03-11T13:30:00.000Z' } }); expect(agenda().has(court(ev.Emil))).toBe(false);
  expect(g.corps.join()).not.toMatch(/Modèle|Fictif|Exemple|séjour|39980010|attendees/); for (const a of g.appels.filter((x) => / (PATCH|POST) .*events/.test(' ' + x))) expect(a).toContain('sendUpdates=none');
  const l = (await sql('select jeton from public.google_agendas'))[0].jeton; expect(l).not.toContain('durable'); expect(l.length).toBeGreaterThan(40);
  await ouvre(j); await verifier(j, 'relié'); await j.screenshot({ path: 'captures/47-agenda-relie.png', animations: 'disabled' }); await boite().getByRole('button', { name: 'Fermer' }).click();
});
test('G3. déplacer, ajouter et supprimer dans Triptik : Google suit', async () => {
  evt('Awa').colorId = '5'; await j.goto('/suivi/semaine'); await j.getByRole('button', { name: /Reculer Awa Modèle/ }).click(); await expect.poll(() => evt('Awa').start.dateTime).toBe('2027-03-12T13:30:00.000Z'); expect(evt('Awa').colorId).toBe('5');
  await boite().getByRole('button', { name: 'Remettre à sa place' }).click(); await expect.poll(() => evt('Awa').start.dateTime).toBe('2027-03-11T13:30:00.000Z');
  const n = vivants().length; await j.keyboard.press('Control+k'); await j.getByRole('combobox').fill('rdv dalia vendredi 16h'); await j.keyboard.press('Enter'); await expect.poll(() => vivants().length).toBe(n + 1);
  await j.locator('.toast').getByRole('button', { name: 'Annuler' }).click(); await expect.poll(() => vivants().length).toBe(n);
});
test('G4. déplacer dans Google : Triptik suit et propose de prévenir', async () => {
  evt('Bilal').start = { dateTime: '2027-03-11T11:00:00+01:00' }; await maj(); const b = j.locator('.bandeau.agenda'); await expect(b).toContainText('Bilal Fictif : rendez-vous déplacé dans Google au jeudi 11 mars à 11h'); expect(await quand('Bilal')).toBe('2027-03-11 11:00'); await verifier(j, 'avis'); await j.screenshot({ path: 'captures/48-agenda-deplace.png', animations: 'disabled' });
  await j.reload(); await expect(b).toContainText('Bilal'); // L'avis reste tant que personne n'a répondu.
  await b.getByRole('button', { name: 'Prévenir' }).click(); await expect(boite().getByRole('textbox')).toHaveValue(/jeudi 11 mars à 11h/); await boite().getByRole('button', { name: 'Remettre à sa place' }).click();
  await expect.poll(() => quand('Bilal')).toBe('2027-03-12 10:00'); await expect.poll(() => evt('Bilal').start.dateTime).toBe('2027-03-12T09:00:00.000Z'); await expect(b).toHaveCount(0); await j.reload(); await j.waitForTimeout(2500); await expect(b).toHaveCount(0);
});
test('G5. supprimer dans Google : rien n’est supprimé sans accord', async () => {
  const b = j.locator('.bandeau.agenda'); evt('Dalia').status = 'cancelled'; await maj(); await expect(b).toContainText('Dalia Exemple : rendez-vous du lundi 15 mars à 9h supprimé dans Google'); expect(await quand('Dalia')).toBe('2027-03-15 09:00');
  await b.getByRole('button', { name: 'Le remettre' }).click(); await expect.poll(() => evt('Dalia').status).toBe('confirmed'); await expect(b).toHaveCount(0);
  evt('Dalia').status = 'cancelled'; await maj(); await b.getByRole('button', { name: 'Le retirer aussi' }).click(); await expect.poll(() => quand('Dalia')).toBeUndefined(); await expect(b).toHaveCount(0);
});
test('G6. pannes : agenda effacé, Google absent, accès coupé', async () => {
  g.agendas.clear(); await maj(); expect(g.agendas.size).toBe(1); expect(evt('Awa').summary).toBe('Rendez-vous Awa'); expect(await quand('Awa')).toBe('2027-03-11 14:30');
  g.panne = true; await ouvre(j); await boite().getByRole('button', { name: 'Mettre à jour' }).click(); await expect(boite()).toContainText('Google ne répond pas'); expect(await quand('Awa')).toBe('2027-03-11 14:30'); g.panne = false;
  g.coupe = true; await boite().getByRole('button', { name: 'Mettre à jour' }).click(); await expect(boite()).toContainText('Google a coupé le lien'); expect((await sql('select jeton from public.google_agendas'))[0].jeton).toBe(''); g.coupe = false;
  await boite().getByRole('button', { name: 'Relier mon agenda' }).click(); await expect(j.locator('.toast')).toContainText('Google Agenda est relié'); await j.waitForTimeout(2000); expect(g.agendas.size).toBe(1);
});
test('G7. un retour forgé ou une autre origine sont refusés', async ({ browser }) => {
  const avant = await sql('select jeton from public.google_agendas'); await j.goto('/api/agenda/retour?code=pirate&state=pirate'); await expect(j.locator('.toast')).toContainText("n'a pas abouti"); expect(await sql('select jeton from public.google_agendas')).toEqual(avant);
  const autre = await j.request.post('/api/agenda', { headers: { origin: 'https://pirate.exemple' }, data: { action: 'delier' } }); expect(autre.status()).toBe(403);
  const c = await browser.newContext(); expect((await c.request.post('/api/agenda', { headers: { origin: 'http://localhost:3000' }, data: { action: 'etat' } })).status()).toBe(401); await c.close();
});
test('G8. Hélène : les créneaux seulement ; retirer le lien efface l’agenda', async ({ browser }) => {
  const n = g.corps.length, h = await entrer(browser, 'helene'); await ouvre(h); await expect(h.locator('dialog.boite[open]')).toContainText('sans aucun nom'); await h.getByRole('button', { name: 'Relier mon agenda' }).click(); await expect(h.locator('.toast')).toContainText('Google Agenda est relié');
  await expect.poll(() => g.agendas.size).toBe(2); await expect.poll(() => vivants().length).toBeGreaterThan(0); await h.waitForTimeout(500); expect([...new Set(vivants().map((e) => e.summary))]).toEqual(['Évaluations Triptik']); expect(g.corps.slice(n).join()).not.toMatch(/Rendez-vous/);
  // Tarik coupe son compte : l'agenda disparaît aussi de Google.
  const u = (await sql("select id from public.profils where prenom = 'Hélène'"))[0].id, t = await entrer(browser, 'tarik'); expect((await t.request.post('/api/comptes', { headers: { origin: 'http://localhost:3000' }, data: { action: 'modifier', id: u, role: 'formateur', actif: false } })).ok()).toBe(true); expect(g.agendas.size).toBe(1); await h.context().close(); await t.context().close();
  await ouvre(j); await boite().getByRole('button', { name: 'Ne plus relier' }).click(); await boite().getByRole('button', { name: 'Oui, retirer' }).click(); await expect(j.locator('.toast')).toContainText('est effacé'); expect(g.agendas.size).toBe(0); expect(await sql('select 1 from public.google_agendas')).toEqual([]); expect(await sql('select 1 from public.google_evenements')).toEqual([]); expect(await quand('Awa')).toBe('2027-03-11 14:30');
});
