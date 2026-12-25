// Captures de la présentation (docs/presentation-triptik). Hors des tests habituels. Données fictives uniquement.
// npx playwright test --config tests/presentation.config.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { analyser, associer, lireCsv, preparerEnvoi } from '../../src/lib/import';
import { connecter, creerComptes, sql, vider } from '../aide';
import { googleSimule } from '../google-simule';
import { entrer } from './outils';

const { g, ouvrir, fermer } = googleSimule(), id: Record<string, string> = {}, ev: Record<string, string> = {}, reperes: Record<string, { x: number; y: number }[]> = {};
const GENS = [['Awa', 'Modèle'], ['Bilal', 'Fictif'], ['Dalia', 'Exemple'], ['Emil', 'Témoin'], ['Farah', 'Essai'], ['Goran', 'Maquette']];
/** Cache le bandeau de test et les messages passagers, puis note où poser les numéros (en % de l'image). */
async function photo(p: Page, nom: string, l: Locator[] = [], pas: [number, number][] = []) {
  await p.addStyleTag({ content: '.bandeau.test,.toast{display:none!important}*{caret-color:transparent!important}' }); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400);
  const v = p.viewportSize()!; reperes[nom] = [];
  for (const [i, x] of l.entries()) { await expect(x, `${nom} ${i + 1}`).toBeVisible(); const b = (await x.boundingBox())!, [dx, dy] = pas[i] ?? [0, 0]; reperes[nom].push({ x: ((b.x + dx) / v.width) * 100, y: ((b.y + dy) / v.height) * 100 }); }
  for (const r of reperes[nom]) { expect(r.y, `${nom} : repère visible`).toBeLessThan(100); expect(r.y).toBeGreaterThanOrEqual(0); }
  await p.screenshot({ path: `docs/presentation-images/${nom}.jpg`, type: 'jpeg', quality: 88, animations: 'disabled' });
}
let signataire = '';
test.beforeAll(async () => { signataire = (await sql('select signataire from public.sessions where active'))[0].signataire; });
test.afterAll(async () => { await sql('update public.sessions set signataire = $1 where active', [signataire]); });
test('captures de la présentation', async ({ browser }) => {
  test.setTimeout(110000); await ouvrir(); await vider(); await creerComptes(); await sql("update public.profils set prenom = 'Camille' where prenom = 'Justine'"); await sql("update public.sessions set signataire = 'Camille' where active"); // Prénom inventé : la présentation ne nomme personne de l'équipe.
  await sql("update public.environnement set decalage = make_interval(days => (date '2027-03-10' - (now() at time zone 'Europe/Paris')::date))");
  const t = await connecter('tarik'), s = (await sql('select id, date_rentree::text d from public.sessions where active'))[0], csv = lireCsv(readFileSync('exemple-tally.csv', 'utf8'));
  await t.rpc('importer', { p_session: s.id, p_lignes: preparerEnvoi(analyser(csv, associer(csv.entetes, {}), s.d, []), new Set()) });
  const gr = (await sql('select id from public.suivi_groupes order by ordre desc'))[0].id;
  for (const [i, [p, n]] of GENS.entries()) id[p] = (await sql("insert into public.suivi_dossiers (groupe_id, prenom, nom, telephone, email, informe_le, dernier_contact) values ($1,$2,$3,$4,$5,'2027-01-05','2027-03-01') returning id", [gr, p, n, `+3363998001${i}`, `${p.toLowerCase()}@exemple.test`]))[0].id;
  const dem = (q: string, code: string, titre: string, etat: string, echeance: string | null, deposee: string | null, fait = '[]') => sql('insert into public.suivi_demarches (dossier_id, code, titre, etat, echeance, deposee_le, fait) values ($1,$2,$3,$4,$5,$6,$7)', [id[q], code, titre, etat, echeance, deposee, fait]);
  await dem('Awa', 'logement-social', 'Demande de logement social', 'a_preparer', '2027-03-08', null, '["e0","p0"]'); await dem('Awa', 'c2s', 'Complémentaire santé solidaire', 'a_preparer', null, null, '["p0"]'); await dem('Dalia', 'c2s', 'Complémentaire santé solidaire', 'deposee', '2027-03-09', '2027-01-08');
  for (const [q, quand, texte] of [['Farah', '2027-03-10 16:00', 'Budget'], ['Awa', '2027-03-11 14:30', 'Logement'], ['Emil', '2027-03-12 09:00', 'Emploi'], ['Dalia', '2027-03-12 11:00', 'Droits'], ['Bilal', '2027-03-09 10:00', 'Logement']])
    ev[q] = (await sql("insert into public.suivi_evenements (dossier_id, type, quand, texte, fait) values ($1,'rdv',($2)::timestamp at time zone 'Europe/Paris',$3,$4) returning id", [id[q], quand, texte, q === 'Bilal']))[0].id;
  await sql("insert into public.suivi_evenements (dossier_id, type, quand, texte, fait) values ($1,'appel','2027-03-01 09:00Z','Attend son avis d’imposition',true)", [id.Awa]);

  const j = await entrer(browser, 'justine'), b = j.locator('dialog[open]'), bouton = (n: string | RegExp, dans: Page | Locator = j) => dans.getByRole('button', { name: n }).first(), va = async (u: string) => { await j.goto('about:blank'); await j.goto(u); };
  await va('/suivi'); const c = j.locator('.carte-focus'); await expect(c).toContainText('logement social');
  await photo(j, 'journee', [j.getByRole('link', { name: 'Suivi social' }), c, bouton('Demande déposée', c), bouton('Plus tard', c), j.getByRole('heading', { name: 'Les 14 prochains jours' })], [[0, 0], [14, 14], [0, 0], [0, 0], [-6, 0]]);
  await j.keyboard.press('Control+k'); await j.getByRole('combobox').fill('rdv dalia lundi 14h30 budget'); await expect(b.getByRole('option').first()).toContainText('Enregistrer');
  await photo(j, 'barre', [j.getByRole('combobox'), b.getByText('Budget', { exact: true }), b.getByRole('option').first()], [[-34, 0], [104, 14], [0, 8]]);

  await va(`/suivi/dossier#${id.Awa}`); await expect(j.getByRole('heading', { name: 'Awa Modèle' })).toBeVisible(); await photo(j, 'dossier', [bouton("C'est fait"), j.getByRole('heading', { name: 'Démarches', exact: true }), j.getByRole('heading', { name: 'Rendez-vous et échanges' })], [[0, 0], [-8, 4], [-8, 4]]);
  await bouton(/Préparer le rendez-vous/).click(); await expect(b).toContainText('La dernière fois'); await photo(j, 'preparation', [b.getByText('La dernière fois'), b.getByText('À faire ensemble'), bouton("Avis d'imposition", b), bouton("Noter l'entretien", b)], [[-12, 6], [-12, 6], [0, 0], [0, 0]]);
  await j.keyboard.press('Escape'); await bouton('Feuille de route').click(); await expect(b).toContainText('Ma feuille de route'); await photo(j, 'feuille', [b.getByText('Démarches à montrer'), b.getByRole('heading', { name: 'Ma feuille de route' })], [[-10, 4], [-14, 6]]);

  await va('/suivi/semaine'); await expect(j.getByText('Budget')).toBeVisible(); await photo(j, 'semaine', [j.locator('a', { hasText: 'Awa Modèle' }), bouton(/Reculer Awa/), bouton('Nouveau rendez-vous')], [[-60, 0], [0, 6], [0, 0]]);
  await bouton(/Reculer Awa/).click(); await expect(b).toContainText('Prévenir Awa'); await photo(j, 'prevenir', [b.getByRole('textbox', { name: 'Message à relire' }), b.getByRole('link', { name: 'Ouvrir le SMS' }), bouton('Oui, envoyé', b), bouton('Remettre à sa place', b)]);
  await bouton('Remettre à sa place', b).click();

  await va(`/suivi/dossier#${id.Awa}`); await j.locator('.demarche', { hasText: 'Demande de logement social' }).locator('.demarche-tete').click(); await expect(bouton('Bloquée')).toBeVisible(); await j.getByRole('heading', { name: 'Démarches', exact: true }).evaluate((x) => scrollTo(0, x.getBoundingClientRect().top + scrollY - 45));
  await photo(j, 'etapes', [j.getByText('Créer la demande en ligne ou au guichet'), bouton("Avis d'imposition"), bouton('Demande déposée'), bouton('Bloquée')], [[-52, 0], [0, 0], [0, 0], [0, 0]]);
  await bouton(/Guide, formulaires/).click(); await expect(b).toContainText('Contacts'); await photo(j, 'guide', [b.getByText('Faire la démarche en ligne'), bouton('Préremplir', b), b.getByText('Contacts', { exact: true })], [[-12, 6], [0, 0], [-12, 6]]);

  await dem('Bilal', 'rsa', 'RSA', 'deposee', '2027-04-02', '2027-03-02'); await dem('Emil', 'compte-bancaire', 'Droit au compte bancaire', 'a_preparer', '2027-03-15', null, JSON.stringify(Array.from({ length: 9 }, (_, i) => `p${i}`))); await dem('Farah', 'domiciliation', 'Domiciliation', 'a_preparer', '2027-03-18', null); await dem('Goran', 'visale', 'Garantie Visale', 'bloquee', null, null);
  await sql("update public.suivi_demarches set note = 'Attend une réponse du propriétaire' where code = 'visale'");
  await va('/suivi/demandes'); const carte = (q: string, d: string) => j.locator('.demande', { hasText: q }).filter({ hasText: d }), zone = (n: string) => j.getByRole('region', { name: n }).getByRole('heading'); await expect(carte('Awa', 'Complémentaire')).toBeVisible();
  await photo(j, 'demandes', [zone('À préparer'), zone('Prêtes à envoyer'), zone('Envoyées'), zone('Bloquées'), bouton('Nouvelle demande')], Array(5).fill([4, 2]));
  const haut = (l: Locator, m = 45) => l.evaluate((x, y) => scrollTo(0, x.getBoundingClientRect().top + scrollY - y), m), titre = (n: string | RegExp) => j.getByRole('heading', { name: n });
  await carte('Awa', 'Complémentaire').click(); await j.getByLabel('Civilité').selectOption('F'); for (const [n, v] of [['Date de naissance', '1990-01-02'], ['Ville de naissance', 'Ville Inventée'], ['Pays de naissance', 'Pays Fictif'], ['Nationalité', 'Fictive'], ['Rue', 'rue Introuvable'], ['Code postal', '59100'], ['Commune', 'Roubaix']]) await j.getByLabel(n, { exact: true }).fill(v); await j.getByLabel('Numéro', { exact: true }).fill('12');
  await j.evaluate(() => { (document.activeElement as HTMLElement)?.blur(); scrollTo(0, 0); }); await photo(j, 'demande', [j.getByLabel('Civilité'), j.getByText(/Ces informations restent/), titre('Envoyer')], [[0, 0], [-30, 0], [-8, 4]]);
  await haut(titre(/Papiers/)); await photo(j, 'demande-documents', [bouton("Avis d'impôt"), bouton('Demander les papiers manquants'), bouton('Préremplir'), bouton('Relire'), bouton(/Tout imprimer/)]);
  await bouton('Tout est réuni').click(); await expect(j.locator('.tete-dossier')).toContainText('Prête à envoyer'); await j.getByLabel('Comment').selectOption('par courrier'); await j.getByLabel('Référence du dossier').fill('AB-12'); await haut(titre('Par courrier ou au guichet'), 60);
  await photo(j, 'demande-envoyer', [titre('Par courrier ou au guichet'), bouton('Préparer le mail'), j.getByLabel('Me le rappeler le'), bouton('Demande envoyée')], [[-8, 4], [0, 0], [0, 0], [0, 0]]);
  await va('/suivi/demandes'); await carte('Dalia', 'Complémentaire').click(); await expect(bouton('Accordée')).toBeVisible(); await bouton('Refusée').click(); await j.evaluate(() => scrollTo(0, 0)); await photo(j, 'demande-reponse', [bouton('Accordée'), bouton('Refusée'), bouton('Il manque un papier'), j.getByLabel(/Date limite du recours/), bouton('Préparer une relance')]);
  for (const [n, u] of [['demarches', 'demarches'], ['documents', 'documents'], ['portails', 'annuaire']]) { await va(`/suivi/${u}`); await j.waitForTimeout(500); await photo(j, n); }

  await va('/suivi/semaine'); await bouton(/^Google Agenda/).click(); await expect(b).toContainText('Relier mon agenda'); await photo(j, 'google', [bouton('Relier mon agenda', b)]);
  await bouton('Relier mon agenda', b).click(); await expect(bouton(/^Google Agenda\s*, relié/)).toBeVisible(); const e = () => [...g.agendas.values()].at(-1)?.get(ev.Emil.replaceAll('-', '')); await expect.poll(() => !!e()).toBe(true); await j.waitForTimeout(1500);
  e()!.start = { dateTime: '2027-03-12T15:00:00+01:00' }; await j.reload(); await expect(j.locator('.bandeau.agenda')).toContainText('Emil'); await photo(j, 'google-avis', [bouton('Prévenir'), bouton("C'est vu")]); await bouton("C'est vu").click(); await expect(j.locator('.bandeau.agenda')).toHaveCount(0); await j.waitForTimeout(500);

  await sql("update public.environnement set decalage = make_interval(days => (date '2027-01-14' - (now() at time zone 'Europe/Paris')::date))"); await va('/'); const ligne = j.locator('table.contacts tbody tr').first(); await expect(ligne).toBeVisible();
  await photo(j, 'recrutement', [j.getByRole('link', { name: 'Recrutement' }), ligne.locator('button.action'), bouton('Colonnes')]);
  await ligne.locator('button.action').click(); await expect(bouton('Ne répond pas')).toBeVisible(); await photo(j, 'appel', [bouton('Disponible'), bouton('Ne répond pas')]);

  await sql("update public.environnement set decalage = make_interval(days => (date '2027-03-10' - (now() at time zone 'Europe/Paris')::date))");
  const m = await (await browser.newContext({ storageState: await j.context().storageState(), viewport: { width: 390, height: 780 }, deviceScaleFactor: 2 })).newPage();
  for (const [n, u] of [['tel-journee', '/suivi'], ['tel-demandes', '/suivi/demandes']]) { await m.goto(u); await expect(m.getByRole('heading', { level: 1 })).toBeVisible(); await m.waitForTimeout(800); await photo(m, n); }
  writeFileSync('docs/presentation-images/reperes.json', JSON.stringify(reperes, null, 1)); await fermer();
});
