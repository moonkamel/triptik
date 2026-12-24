// Suivi social : parcours complet de Justine, confidentialité, écrans. Données fictives uniquement.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { creerComptes, sql, vider } from '../aide';
import { entrer, verifier } from './outils';

test.describe.configure({ mode: 'serial' });
const capture = (p: Page, n: string, fullPage = false) => p.screenshot({ path: `captures/${n}.png`, animations: 'disabled', fullPage });
const large = async (p: Page) => expect(await p.evaluate(() => document.documentElement.scrollWidth), 'largeur').toBeLessThanOrEqual(p.viewportSize()!.width);
let j: Page; const requetes: string[] = [], adresses: string[] = [];
const dossierDe = async (nom: string) => (await sql('select * from public.suivi_dossiers where nom = $1', [nom]))[0];
const enregistre = (p: Page, t: string | RegExp) => expect(p.getByText(t).first()).toBeVisible();

test.beforeAll(async ({ browser }) => {
  await vider(); await creerComptes(); await sql("update public.environnement set decalage = make_interval(days => (date '2027-03-10' - (now() at time zone 'Europe/Paris')::date))");
  const s = (await sql('select id from public.sessions where active'))[0].id;
  for (const [pr, n, e] of [['Awa', 'Modèle', 'integre'], ['Bilal', 'Fictif', 'integre'], ['Chiara', 'Sortie', 'a_appeler']]) await sql('insert into public.candidats (session_id, prenom, nom, telephone, email, etape) values ($1,$2,$3,$4,$5,$6)', [s, pr, n, '+3363998000' + pr.length, `${pr.toLowerCase()}@exemple.test`, e]);
  j = await entrer(browser, 'justine');
  j.on('request', (r) => { requetes.push(`${r.url()} ${r.postData() ?? ''}`); if (r.url().startsWith('http://localhost:3000')) adresses.push(r.url()); });
});

test('S1. ouvrir les dossiers des personnes intégrées, après information', async () => {
  await j.getByRole('link', { name: 'Suivi social' }).click(); await expect(j.getByRole('heading', { name: 'Bonjour Justine' })).toBeVisible();
  for (const n of ['Session 4', 'Session 3', 'Session 2']) await expect(j.getByRole('heading', { name: n })).toBeVisible();
  await j.locator('.carte-session', { hasText: 'Session 4' }).getByRole('button', { name: 'Ajouter' }).click();
  const b = j.locator('dialog[open]'); await expect(b.getByText('Awa Modèle')).toBeVisible(); await expect(b.getByText('Chiara')).toHaveCount(0);
  await b.getByRole('button', { name: 'Tout cocher' }).click(); await expect(b.getByRole('button', { name: 'Ouvrir 2 dossiers' })).toBeDisabled();
  await b.getByLabel(/a reçu l'information/).check(); await verifier(j, 'ouvrir'); await b.getByRole('button', { name: 'Ouvrir 2 dossiers' }).dblclick();
  await expect(b).toHaveCount(0); expect((await sql('select count(*) n from public.suivi_dossiers'))[0].n).toBe('2');
});
test('S2. anciennes sessions : une liste collée', async () => {
  await j.locator('.carte-session', { hasText: 'Session 3' }).getByRole('button', { name: 'Ajouter' }).click(); const b = j.locator('dialog[open]');
  await b.getByRole('button', { name: 'Une liste' }).click(); const z = b.getByRole('textbox', { name: /Prénom ; Nom/ });
  await z.fill('Dalia ; Exemple ; 06 39 98 00 11\nSansNom\nEmil\tTémoin\t0639980012'); await expect(b.getByText('Ligne à corriger : 2')).toBeVisible();
  await z.fill('Dalia ; Exemple ; 06 39 98 00 11\nEmil\tTémoin\t0639980012\nFarah ; Essai ;'); await b.getByLabel(/a reçu l'information/).check(); await b.getByRole('button', { name: 'Ouvrir 3 dossiers' }).click(); await expect(b).toHaveCount(0);
  expect((await dossierDe('Exemple')).telephone).toBe('+33639980011');
});
test('S3. démarches : étapes, dépôt, échéance de relance', async () => {
  await j.getByRole('link', { name: 'Personnes', exact: true }).click(); await j.locator('.personnes').getByRole('link', { name: 'Awa Modèle' }).click(); await expect(j.getByRole('heading', { name: 'Awa Modèle' })).toBeVisible(); await expect(j.locator('.suite')).toContainText('Ajoutez une première démarche');
  await j.locator('section', { has: j.getByRole('heading', { name: 'Démarches' }) }).getByRole('button', { name: 'Ajouter' }).click(); const b = j.locator('dialog[open]');
  await expect(b.getByText(/MDPH/)).toHaveCount(0);
  for (const c of ['Complémentaire santé solidaire', 'Demande de logement social', 'RSA']) await b.getByLabel(new RegExp(c, 'i')).first().check();
  await verifier(j, 'choix des démarches'); await b.getByRole('button', { name: 'Ajouter 3 démarches' }).click(); await expect(b).toHaveCount(0);
  const d = await dossierDe('Modèle'), lire = async (c: string) => (await sql('select etat, fait, echeance::text, deposee_le::text from public.suivi_demarches where dossier_id = $1 and code = $2', [d.id, c]))[0];
  const carte = j.locator('.demarche').filter({ hasText: /complémentaire santé/i }); await carte.locator('.demarche-tete').click(); await carte.locator('.parcours button').first().click(); await expect.poll(async () => (await lire('c2s')).fait).toEqual(['e0']);
  await carte.getByRole('button', { name: 'Demande déposée' }).click(); await enregistre(j, /Relance proposée le/); expect(await lire('c2s')).toMatchObject({ etat: 'deposee', deposee_le: '2027-03-10', echeance: '2027-05-09' });
  const l = j.locator('.demarche').filter({ hasText: /logement social/i }); await l.locator('.demarche-tete').click(); await l.getByRole('button', { name: 'Bloquée' }).click(); await expect.poll(async () => (await lire('logement-social')).etat).toBe('bloquee');
  await l.getByRole('textbox', { name: 'Note' }).fill('Attend le dernier avis d’imposition'); await l.getByRole('button', { name: 'Enregistrer la note' }).click(); await expect(l.getByRole('button', { name: 'Enregistrer la note' })).toHaveCount(0);
});
test('S4. rendez-vous, objectifs, textes interdits', async () => {
  const n = j.locator('form.noter'); await n.getByRole('button', { name: 'Rendez-vous' }).click(); await n.getByLabel('Date').fill('2027-03-16'); await n.getByLabel('Heure').fill('14:30'); await n.getByRole('textbox', { name: /Objet/ }).fill('Préparer la demande de logement'); await n.getByRole('button', { name: 'Noter le rendez-vous' }).dblclick(); await enregistre(j, 'Rendez-vous noté');
  expect((await sql("select to_char(quand at time zone 'Europe/Paris','YYYY-MM-DD HH24:MI') q from public.suivi_evenements"))).toEqual([{ q: '2027-03-16 14:30' }]);
  await n.getByRole('button', { name: 'Appel' }).click(); const t = n.getByRole('textbox', { name: /retenir/ }); await t.fill('Son numéro : 2 85 05 59 512 123 45'); await expect(n.getByRole('alert')).toContainText('sécurité sociale'); await expect(n.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
  await t.fill('Parle de sa grossesse'); await expect(n.getByRole('alert')).toContainText('santé'); await t.fill('Avis d’imposition demandé'); await expect(n.getByRole('alert')).toHaveCount(0); await n.getByRole('button', { name: 'Enregistrer' }).click(); await enregistre(j, 'Échange noté');
  await j.getByLabel('Nouvel objectif').fill('Obtenir un logement stable'); await j.getByLabel('Nouvel objectif').press('Enter'); await expect(j.locator('.objectif')).toHaveCount(1); await j.waitForTimeout(300); await verifier(j, 'dossier'); await large(j); await capture(j, '23-suivi-dossier', true);
});
test('S5. ma journée et liste reflètent la base', async () => {
  const [d, e] = [await dossierDe('Exemple'), await dossierDe('Témoin')];
  await sql("update public.suivi_dossiers set dernier_contact = '2027-01-20' where id = $1", [d.id]); await sql("insert into public.suivi_demarches (id, dossier_id, code, titre, echeance) values (gen_random_uuid(), $1, 'titre-sejour', 'Renouveler le titre de séjour', '2027-03-08')", [e.id]);
  await j.goto('/suivi'); const t = j.locator('.taches'); await j.getByText(/Voir toute la liste/).click();
  await expect(t.locator('li').first()).toContainText('2 jours de retard'); await expect(t).toContainText('Prendre des nouvelles'); await expect(t).toContainText('bloquée'); await expect(j.locator('.agenda')).toContainText('14h30');
  await j.waitForTimeout(300); await verifier(j, 'journée'); await large(j); await capture(j, '22-suivi-journee', true);
  await j.getByRole('link', { name: 'Personnes', exact: true }).click(); await expect(j.locator('.personnes li')).toHaveCount(5); await j.getByRole('button', { name: 'Session 3' }).click(); await expect(j.locator('.personnes li')).toHaveCount(3); await j.getByRole('button', { name: 'Toutes' }).click(); await verifier(j, 'personnes'); await large(j); await capture(j, '24-suivi-personnes');
  await j.getByLabel('Chercher une personne').fill('temoin'); await expect(j.locator('.personnes li')).toHaveCount(1);
});
test('S6. CERFA prérempli : la date de naissance et l’adresse ne partent nulle part', async () => {
  await j.goto(`/suivi/dossier#${(await dossierDe('Modèle')).id}`); const l = j.locator('.demarche').filter({ hasText: /logement social/i }); await l.locator('.demarche-tete').click(); await l.getByRole('button', { name: /Guide, formulaires/ }).click(); await j.waitForTimeout(300); await verifier(j, 'guide'); await capture(j, '25-suivi-guide');
  await j.getByRole('button', { name: 'Préremplir' }).first().click(); const b = j.locator('dialog[open]').last();
  await expect(b.getByLabel('Nom de naissance')).toHaveValue(/Modèle/); await b.getByLabel('Date de naissance').fill('1990-02-01'); await b.getByLabel('Rue').fill('rue Introuvable'); await b.getByLabel('Code postal').fill('59100'); await verifier(j, 'préremplir'); await capture(j, '26-suivi-cerfa');
  const avant = requetes.length, [f] = await Promise.all([j.waitForEvent('download'), b.getByRole('button', { name: 'Télécharger le PDF' }).click()]);
  const pdf = (await PDFDocument.load(readFileSync(await f.path()))).getForm(); expect(pdf.getTextField('2. Date de naissance').getText()).toBe('01021990'); expect(pdf.getTextField('2. Adresse du logement Voie').getText()).toBe('rue Introuvable');
  await expect(b.getByRole('status')).toContainText('Formulaire téléchargé. Relisez-le'); expect(requetes.slice(avant).join('\n')).toContain('{"numero":"14069"}'); expect(requetes.join('\n')).not.toMatch(/Introuvable|1990-02-01|01021990/);
  await j.keyboard.press('Escape'); await j.keyboard.press('Escape');
});
test('S7. courrier, documents, guides, annuaire', async () => {
  await j.goto(`/suivi/dossier#${(await dossierDe('Modèle')).id}`); await j.getByRole('button', { name: "Relance d'une demande sans réponse" }).click(); const b = j.locator('dialog[open]'); await expect(b.getByRole('textbox', { name: /Courrier/ })).toHaveValue(/Awa Modèle/); await expect(b.getByText(/entre crochets à compléter/)).toBeVisible(); await verifier(j, 'courrier');
  await j.emulateMedia({ media: 'print' }); await expect(j.locator('body > .papier')).toBeVisible(); await expect(j.locator('.tete-dossier')).toBeHidden(); await j.emulateMedia({ media: 'screen' }); await j.keyboard.press('Escape');
  await j.emulateMedia({ media: 'print' }); await expect(j.locator('.papier')).toContainText('Obtenir un logement stable'); await expect(j.locator('.entete')).toBeHidden(); await j.emulateMedia({ media: 'screen' });
  for (const [n, u, c] of [['guides', 'demarches', '27'], ['documents', 'documents', '28'], ['annuaire', 'annuaire', '29']]) { await j.goto(`/suivi/${u}`); await expect(j.locator('h1')).toBeVisible(); await j.waitForTimeout(300); await verifier(j, n); await large(j); await capture(j, `${c}-suivi-${n}`); }
  await j.goto('/suivi/documents'); await j.getByRole('button', { name: 'Vérifier les versions' }).click(); await expect(j.getByText('Tout est à jour')).toBeVisible({ timeout: 45000 });
  await j.goto('/suivi/demarches'); await j.getByLabel('Chercher une démarche').fill('MDPH'); await j.locator('.cartes-demarches button').first().click(); await expect(j.locator('dialog[open]')).toContainText('Guide seulement'); await j.keyboard.press('Escape');
});
test('S8. deux onglets : la seconde modification est refusée, rien n’est écrasé', async () => {
  const d = await dossierDe('Modèle'); await j.goto(`/suivi/dossier#${d.id}`); await expect(j.getByRole('heading', { name: 'Awa Modèle' })).toBeVisible(); await sql("update public.suivi_dossiers set email = 'ailleurs@exemple.test' where id = $1", [d.id]);
  await j.getByRole('button', { name: 'Clore le dossier' }).click(); await enregistre(j, /vient de changer/); expect(await dossierDe('Modèle')).toMatchObject({ statut: 'actif', email: 'ailleurs@exemple.test' }); await expect(j.getByRole('button', { name: 'ailleurs@exemple.test' })).toBeVisible();
});
test('S9. Tarik ne voit que des nombres, les formateurs rien', async ({ browser }) => {
  for (const n of ['tarik', 'helene'] as const) {
    const p = await entrer(browser, n), recu: string[] = []; p.on('response', async (r) => { if (r.url().includes('/rest/')) recu.push(await r.text().catch(() => '')); });
    await p.goto('/suivi/personnes'); await expect(p).not.toHaveURL(/personnes/); await p.goto('/suivi');
    if (n === 'tarik') { await expect(p.getByRole('heading', { name: 'Suivi social en chiffres' })).toBeVisible(); await expect(p.locator('.carte-session')).toHaveCount(3); await expect(p.getByText('moins de 5').first()).toBeVisible(); await verifier(p, 'chiffres'); await capture(p, '30-suivi-chiffres'); await expect(p.locator('body')).not.toContainText('Exemple'); expect(recu.join('')).not.toContain('Dalia'); }
    else { await expect(p).not.toHaveURL(/suivi/); await expect(p.locator('.pile, .personnes, .carte-session')).toHaveCount(0); }
    expect(await p.evaluate(async () => (await fetch('/api/cerfa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"numero":"14069"}' })).status)).toBe(403);
    await p.context().close();
  }
});
test('S10. téléphone, suppression, aucun identifiant dans les adresses', async () => {
  await j.setViewportSize({ width: 390, height: 844 });
  for (const u of ['', '/semaine', '/personnes', '/demarches', '/documents', '/annuaire', `/dossier#${(await dossierDe('Modèle')).id}`]) { await j.goto('about:blank'); await j.goto(`/suivi${u}`); await expect(j.locator('h1').first()).toBeVisible(); await j.waitForTimeout(200); await large(j); }
  await capture(j, '31-suivi-telephone'); await j.setViewportSize({ width: 1366, height: 768 });
  await j.getByRole('button', { name: 'Supprimer le dossier' }).click(); const b = j.locator('dialog[open]'); await expect(b.getByRole('button', { name: 'Supprimer définitivement' })).toBeDisabled(); await b.getByLabel(/SUPPRIMER/).fill('SUPPRIMER'); await b.getByRole('button', { name: 'Supprimer définitivement' }).click();
  await expect(j).toHaveURL(/personnes/); expect(await dossierDe('Modèle')).toBeUndefined(); expect((await sql('select count(*) n from public.suivi_evenements'))[0].n).toBe('0');
  const ids = (await sql('select id from public.suivi_dossiers')).map((x) => x.id); for (const a of adresses) { expect(a).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/); for (const i of ids) expect(a).not.toContain(i); }
});
