import { execSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { code, connecter, creerComptes, email, MDP, sql, vider, type Nom } from '../aide';

test.describe.configure({ mode: 'serial' });
const INTERDITS = ['document-secret', 'Inventée', 'Réfugié', 'Protection subsidiaire', 'protection temporaire', 'Roumaine', 'rythréenne', 'Afghane', 'Guinéenne', 'RSA', 'Mineur', "Demandeur d'asile", '12/03/2024', 'Apprendre le français pour travailler', 'Carte en cours', '14/06/2010'];
const capture = (p: Page, n: string) => p.screenshot({ path: `captures/${n}.png`, animations: 'disabled' });

async function entrer(b: Browser, n: Nom): Promise<Page> {
  const p = await (await b.newContext({ permissions: ['clipboard-write', 'clipboard-read'] })).newPage();
  p.on('pageerror', (e) => { throw e; });
  await p.goto('/');
  await expect(p).toHaveURL(/connexion/);
  await p.getByLabel('Mail').fill(email(n)); await p.getByLabel('Mot de passe', { exact: true }).fill(MDP);
  await p.getByRole('button', { name: 'Continuer' }).click();
  await p.getByLabel('Code à 6 chiffres').fill(code(n)); await p.getByRole('button', { name: 'Valider' }).click();
  await expect(p.getByRole('navigation', { name: 'Menu principal' })).toBeVisible({ timeout: 15000 });
  return p;
}
/** Vérification n° 4 : chaque candidat actif est dans un seul compteur. */
async function somme(p: Page) {
  await expect.poll(async () => {
    const n = (await p.locator('[data-compteur] > b').allTextContents()).map(Number), actifs = Number((await sql("select count(*) n from public.candidats where etape in ('a_appeler','a_rappeler','attente_prescripteur','convoque','convocation_confirmee')"))[0].n);
    return [n.length, n.reduce((a, b) => a + b, 0) - actifs];
  }).toEqual([5, 0]);
  expect(Number(await p.locator('[data-test=total]').textContent())).toBe((await p.locator('[data-compteur] > b').allTextContents()).map(Number).reduce((a, b) => a + b, 0));
}
const compteur = (p: Page, n: string) => p.locator(`button[data-compteur=${n}]`);
const ligne = (p: Page, nom: string) => p.locator('tr', { hasText: nom });
async function aller(p: Page, jour: string) { await p.goto('/'); await p.getByLabel('Aller au').fill(jour); await expect(p.locator('.bandeau.test')).toContainText(new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(jour)).replace(/^1 /, '1er ')); }
const envoye = async (p: Page) => { await p.getByRole('button', { name: 'Oui, envoyé' }).click(); await expect(p.locator('dialog[open]')).toHaveCount(0); };

let j: Page, t: Page, h: Page;
test.beforeAll(async ({ browser }) => { await vider(); await creerComptes(); await sql("update public.environnement set decalage = make_interval(days => (date '2027-01-14' - (now() at time zone 'Europe/Paris')::date))"); j = await entrer(browser, 'justine'); });

test('1 et 2. import, réimport, aucune colonne interdite nulle part', async () => {
  const requetes: string[] = [];
  j.on('request', (r) => requetes.push(r.url() + ' ' + (r.postData() ?? '')));
  await expect(j.getByRole('heading', { name: 'Glissez ici le fichier Tally' })).toBeVisible();
  await capture(j, '01-premier-lancement');
  await j.locator('[data-test=fichier]').setInputFiles('exemple-tally.csv');
  await expect(j.getByRole('heading', { name: '37 nouveaux, 1 déjà connu, 2 à vérifier' })).toBeVisible();
  await expect(j.locator('[data-test=raisons]')).toContainText('Mineur(e) à la date de rentrée');
  await expect(j.getByRole('button', { name: "Répondez d'abord aux doutes" })).toBeDisabled();
  await j.getByRole('button', { name: 'Nouvelle personne' }).first().click(); await j.getByRole('button', { name: 'Même personne, ignorer' }).last().click();
  await j.screenshot({ path: 'captures/02-import.png', fullPage: true });
  await j.getByRole('button', { name: 'Ajouter 38 candidats' }).click();
  await expect(j.locator('table.contacts tbody tr')).toHaveCount(38);
  await somme(j);
  await j.goto('/import'); await j.locator('[data-test=fichier]').setInputFiles('exemple-tally.csv');
  await expect(j.getByRole('heading', { name: /^0 nouveau, 39 déjà connus, 1 à vérifier/ })).toBeVisible();
  await j.getByRole('button', { name: 'Même personne, ignorer' }).click();
  await expect(j.getByRole('button', { name: 'Rien à ajouter' })).toBeDisabled();
  expect((await sql('select count(*) n from public.candidats'))[0].n).toBe('38');

  const base = execSync('docker exec supabase_db_triptik pg_dump -U postgres --data-only --schema=public --schema=auth postgres', { maxBuffer: 5e7 }).toString();
  const journaux = execSync("for c in $(docker ps --format '{{.Names}}'); do docker logs $c 2>&1; done", { maxBuffer: 2e8 }).toString();
  expect(requetes.some((r) => r.includes('importer'))).toBe(true); expect(base).toContain('Tesfay');
  for (const m of INTERDITS) { expect(requetes.join('\n'), `requête : ${m}`).not.toContain(m); expect(base, `base : ${m}`).not.toContain(m); expect(journaux, `journaux : ${m}`).not.toContain(m); }
  for (const m of ['Tesfay', '63998', 'nadia.petit']) expect(requetes.map((r) => r.split(' ')[0]).join('\n'), 'adresses').not.toContain(m);
  expect(journaux).not.toContain('Tesfay');
});

test('formule importée : affichée comme du texte, jamais exécutée', async () => {
  await j.goto('/'); await expect(j.getByText('=Hyperlink', { exact: false }).first()).toBeVisible();
  await expect(j.locator('table.contacts a')).toHaveCount(0);
});

test('au moins 10 candidats visibles en 1366 × 768', async () => {
  const n = await j.locator('table.contacts tbody tr').evaluateAll((l) => l.filter((x) => x.getBoundingClientRect().bottom <= innerHeight).length);
  await capture(j, '03-tableau-de-bord');
  console.log('lignes visibles :', n); expect(n).toBeGreaterThanOrEqual(10);
  const petits = await j.locator('table.contacts tbody *').evaluateAll((l) => Math.min(...l.filter((x) => x.textContent).map((x) => parseFloat(getComputedStyle(x).fontSize)))); expect(petits).toBeGreaterThanOrEqual(14);
});

test('3 et 4. un candidat qui ne répond jamais, jour après jour', async () => {
  const nom = 'Yonas Kidane', l = ligne(j, nom);
  await expect(l).toHaveAttribute('data-compteur', 'a_contacter');
  await l.getByRole('button', { name: `Appeler ${nom}` }).click();
  await expect(j.getByRole('heading', { name: nom })).toBeVisible(); await capture(j, '04-mode-appel');
  await j.getByRole('button', { name: 'Ne répond pas' }).click();
  await expect(j.getByRole('heading', { name: `SMS à ${nom}` })).toBeVisible(); await expect(j.locator('.qr img')).toBeVisible(); await capture(j, '05-sms-manuel');
  await envoye(j);
  const etapes: [string, string, string | null][] = [['2027-01-15', 'en_attente', null], ['2027-01-18', 'a_relancer', 'Appeler'], ['2027-01-19', 'en_attente', null], ['2027-01-20', 'a_relancer', 'Relancer par SMS'], ['2027-01-21', 'en_attente', null], ['2027-01-22', 'prescripteur', 'Contacter le prescripteur par mail'], ['2027-01-26', 'en_attente', null], ['2027-01-27', 'prescripteur', 'Relancer le prescripteur par SMS'], ['2027-01-29', 'en_attente', null], ['2027-02-01', 'prescripteur', 'Proposer « Injoignable »']];
  for (const [jour, c, action] of etapes) {
    await aller(j, jour);
    await expect(l, jour).toHaveAttribute('data-compteur', c); await somme(j);
    if (!action) continue;
    await l.getByRole('button', { name: action, exact: true }).click();
    if (action === 'Appeler') { await j.getByRole('button', { name: 'Ne répond pas' }).click(); await expect(j.getByRole('heading', { name: /SMS à/ })).toBeVisible(); await j.getByRole('button', { name: 'Non', exact: true }).click(); }
    else if (action.startsWith('Proposer')) { await j.getByRole('button', { name: 'Sortir : Injoignable' }).click(); }
    else await envoye(j);
    await expect(j.locator('dialog[open]')).toHaveCount(0);
  }
  await expect(j.locator('[data-test=sortis]')).toHaveText('1'); await expect(l).toHaveCount(0); await somme(j);
  await j.locator('.toast').getByRole('button', { name: 'Annuler' }).click(); await expect(l).toBeVisible(); await somme(j);
  await capture(j, '06-relances-en-retard');
});

test("9. de la fin de l'appel à la convocation prête : 3 clics au maximum", async () => {
  await ligne(j, 'Mariam Diallo').getByRole('button', { name: 'Appeler Mariam Diallo' }).click();
  let clics = 0; const clic = async (n: string | RegExp) => { await j.getByRole('button', { name: n }).first().click(); clics++; };
  await clic('Disponible'); await capture(j, '07-creneaux'); await clic(/lun\. 8 févr\./);
  await expect(j.getByRole('heading', { name: 'SMS à Mariam Diallo' })).toBeVisible();
  await expect(j.getByRole('textbox', { name: 'Message' })).toHaveValue(/Date : lundi 8 février\nHeure : 9h/);
  console.log('clics :', clics); expect(clics).toBeLessThanOrEqual(3);
  await capture(j, '08-convocation'); await envoye(j);
});

test('5. deux comptes en même temps : direct, présence, pas d’écrasement', async ({ browser }) => {
  t = await entrer(browser, 'tarik'); await j.goto('/'); await expect(ligne(j, 'Farid Ahmadi')).toBeVisible();
  await ligne(j, 'Farid Ahmadi').getByRole('button', { name: 'Farid Ahmadi Lille' }).click();
  await expect(ligne(t, 'Farid Ahmadi')).toContainText('Justine est sur cette fiche'); await capture(t, '09-collegue-sur-la-fiche');
  await j.getByLabel('Note').fill('Rappeler après 16h'); await j.getByLabel('Note').blur(); await expect(j.locator('.toast')).toContainText('Enregistré');
  await j.locator('dialog').getByRole('button', { name: 'Fermer' }).first().click();
  await expect(ligne(t, 'Farid Ahmadi')).not.toContainText('Justine est sur');
  const avant = await compteur(t, 'a_relancer').locator('b').textContent();
  await ligne(j, 'Farid Ahmadi').getByRole('button', { name: 'Appeler Farid Ahmadi' }).click(); await j.getByRole('button', { name: 'Ne répond pas' }).click();
  await expect(ligne(t, 'Farid Ahmadi')).toContainText('Pas de réponse'); // sans recharger la page de Tarik
  expect(Number(await compteur(t, 'a_relancer').locator('b').textContent())).toBe(Number(avant) + 1); await somme(t);
  await j.getByRole('button', { name: 'Non', exact: true }).click(); await j.goto('/');
});

test('6. chaque compte ne voit que ce qu’il doit, même en appelant le serveur', async ({ browser }) => {
  h = await entrer(browser, 'helene');
  await expect(h).toHaveURL(/evaluations/); await expect(h.getByText('Mariam Diallo').first()).toBeVisible();
  for (const x of ['/', '/salesforce', '/reglages', '/bilan', '/import']) { await h.goto(x); await expect(h).toHaveURL(/evaluations/); }
  expect(await h.content()).not.toContain('639980');
  await j.goto('/reglages'); await expect(j).toHaveURL('http://localhost:3000/');
  const appel = (p: Page, u: string, d: object) => p.evaluate(async ([a, b]) => (await fetch(a as string, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).status, [u, d] as const);
  const m = { candidats: [{ id: crypto.randomUUID(), version: 1 }], cible: 'candidat', prescripteur: null, canal: 'sms', modele: 'relance', objet: '', texte: 'x', cle: crypto.randomUUID() };
  expect(await appel(h, '/api/envoi', m)).toBe(403); expect(await appel(h, '/api/comptes', { action: 'liste' })).toBe(403); expect(await appel(j, '/api/comptes', { action: 'liste' })).toBe(403); expect(await appel(t, '/api/comptes', { action: 'liste' })).toBe(200);
  expect((await fetch('http://localhost:3000/api/comptes', { method: 'POST', body: '{}' })).status).toBe(401); expect((await fetch('http://localhost:3000/api/messagerie', { method: 'POST', body: '{"type":"statut","id":"x","statut":"recu"}' })).status).toBe(401);
});

test('8. relancer 5 candidats d’un coup en mode connecté simulé', async () => {
  await t.goto('/reglages#envoi'); await t.getByRole('radio', { name: /Connecté/ }).click(); await expect(t.getByRole('radio', { name: /Connecté/ })).toBeChecked();
  // Heure de bureau garantie, quelle que soit l'heure réelle du test.
  await sql("update public.environnement set decalage = date_trunc('day', decalage)"); await j.goto('/');
  const externes: string[] = []; j.on('request', (r) => { if (!/localhost|127\.0\.0\.1/.test(r.url()) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) externes.push(r.url()); });
  const noms = ['Olena Bondar', 'Sekou Camara', 'Rahel Haile', 'Idris Noor', 'Fatou Sylla'];
  for (const n of noms) await j.getByLabel(`Choisir ${n}`).check();
  await j.getByRole('button', { name: 'Relancer par SMS', exact: true }).first().click();
  await expect(j.locator('.lots li')).toHaveCount(5); await capture(j, '10-relance-groupee');
  const b = j.getByRole('button', { name: 'Envoyer 5 SMS' });
  if (await b.count()) {
    await b.click(); await j.getByRole('button', { name: "Confirmer l'envoi" }).dblclick();
    await expect(j.getByText('5 sur 5 faits')).toBeVisible(); await expect(j.locator('.lots').getByText('Envoi simulé')).toHaveCount(5); await capture(j, '11-envoi-simule');
    const r = await sql("select statut_envoi, id_externe from public.contacts where statut_envoi is not null"); expect(r).toHaveLength(5); expect(r.every((x) => x.id_externe.startsWith('sim-') && x.statut_envoi === 'recu')).toBe(true);
    expect(externes).toEqual([]);
    // Une réponse « Oui ! » arrive du prestataire : elle s'affiche en direct.
    await j.getByRole('button', { name: 'Terminer' }).click();
    const corps = JSON.stringify({ type: 'reponse', id: r[0].id_externe, texte: 'Oui !' }), signature = createHmac('sha256', process.env.MESSAGERIE_SECRET!).update(corps).digest('hex');
    expect((await fetch('http://localhost:3000/api/messagerie', { method: 'POST', body: corps, headers: { 'x-signature': signature } })).status).toBe(200);
    await expect(j.getByText('A répondu OUI : choisir une date')).toBeVisible(); await somme(j);
  } else { test.info().annotations.push({ type: 'horaire', description: 'hors horaires SMS' }); throw new Error('Test lancé hors horaires SMS (9h-19h, Paris)'); }
  await t.getByRole('radio', { name: /Manuel/ }).click(); await expect(t.getByRole('radio', { name: /Manuel/ })).toBeChecked();
});

test('un seul mail pour un prescripteur qui a plusieurs candidats', async () => {
  const js = await connecter('justine'), c = await sql("select c.id, c.version from public.candidats c join public.prescripteurs p on p.id = c.prescripteur_id where p.nom = 'Petit' and c.etape = 'a_appeler' limit 2");
  for (const x of c) { await js.rpc('agir', { p_candidat: x.id, p_version: x.version, p_action: 'appel', p: { resultat: 'ne_repond_pas' }, p_cle: crypto.randomUUID() }); await sql("insert into public.contacts (session_id, candidat_id, cible, canal, modele, texte, quand) select session_id, id, 'candidat', 'sms', 'relance', 'x', public.maintenant() - interval '10 days' from public.candidats, generate_series(1, 2) where id = $1", [x.id]); await sql("update public.contacts set quand = quand - interval '12 days' where candidat_id = $1 and canal = 'appel'", [x.id]); }
  await j.goto('/'); await expect(j.locator('.bandeau.orange')).toContainText('Nadia Petit a'); await capture(j, '12-mail-groupe');
  await j.getByRole('button', { name: 'Écrire un seul mail' }).click(); await expect(j.locator('.lots li')).toHaveCount(1); await expect(j.locator('.texte-message')).toContainText('plusieurs personnes');
  await j.getByRole('button', { name: 'Envoyé', exact: true }).click(); await expect(j.locator('.lots .etiquette.vert')).toBeVisible(); await j.getByRole('button', { name: 'Terminer' }).click(); await expect(j.locator('.bandeau.orange')).toHaveCount(0); await somme(j);
});

test('7. convoquer, évaluer, comité, résultats', async () => {
  const js = await connecter('justine'), cr = (await sql("select id from public.creneaux order by debut limit 1"))[0].id;
  for (const n of ['Haddad', 'Traoré', 'Karimi']) { const x = (await sql('select id, version from public.candidats where nom = $1', [n]))[0]; const r = await js.rpc('agir', { p_candidat: x.id, p_version: x.version, p_action: 'appel', p: { resultat: 'disponible', creneau_id: cr }, p_cle: crypto.randomUUID() }); expect(r.error).toBeNull(); }
  await aller(j, '2027-02-08'); await h.goto('/evaluations');
  for (const n of ['Mariam Diallo', 'Lina Haddad', 'Moussa Traoré']) { const a = h.getByRole('article', { name: n }); await a.getByRole('button', { name: 'Présent' }).click(); await a.getByLabel('Production orale').selectOption('A1.1'); await a.getByLabel('Smartphone').selectOption('Débutant'); await expect(a.getByLabel('Smartphone')).toHaveValue('debutant'); }
  await h.getByRole('article', { name: 'Zahra Karimi' }).getByRole('button', { name: 'Absent' }).click(); await expect(h.getByRole('article', { name: 'Zahra Karimi' })).toHaveCount(0);
  await capture(h, '13-evaluations');
  await expect(ligne(j, 'Zahra Karimi')).toHaveAttribute('data-compteur', 'a_relancer'); await somme(j);
  await j.goto('/evaluations'); await expect(j.getByRole('article', { name: 'Mariam Diallo' })).toBeVisible(); await j.pdf({ path: 'captures/feuille-du-jour.pdf', preferCSSPageSize: true });
  const feuille = execSync('pdftotext -layout captures/feuille-du-jour.pdf -').toString(); for (const x of ['lundi 8 février', '9h', 'Diallo', 'Haddad', '06 39 98 00 02', 'Informations vérifiées']) expect(feuille).toContain(x); expect(feuille).not.toContain('Tableau de bord'); expect(feuille.split('\f').length - 1).toBe(1);
  await j.goto('/comite'); await j.locator('.carte-comite', { hasText: 'Mariam Diallo' }).dragTo(j.locator('[data-colonne=a11]')); await expect(j.locator('[data-colonne=a11]')).toContainText('Mariam Diallo');
  await j.getByRole('button', { name: "Placer Moussa Traoré : Liste d'attente" }).click(); await expect(j.locator('[data-colonne=attente]')).toContainText('Moussa');
  await j.getByRole('button', { name: 'Placer Lina Haddad : Non retenu' }).click(); await expect(j.locator('dialog').getByRole('button', { name: 'Non retenu' })).toBeDisabled(); await j.locator('dialog select').selectOption('Niveau inadapté'); await j.locator('dialog').getByRole('button', { name: 'Non retenu' }).click(); await expect(j.locator('[data-colonne=non_retenu]')).toContainText('Lina');
  await expect(h.locator('body')).toBeVisible(); await capture(j, '14-comite');
  const avant = (await sql('select count(*) n from public.contacts'))[0].n; await j.getByRole('button', { name: 'Valider les décisions' }).click(); await j.getByRole('button', { name: 'Oui, valider' }).click(); await expect(j.getByText('Les messages sont prêts.')).toBeVisible(); expect((await sql('select count(*) n from public.contacts'))[0].n).toBe(avant);
  await j.goto('/resultats'); await expect(ligne(j, 'Lina Haddad')).toContainText("Appeler d'abord (conseillé)");
  await ligne(j, 'Lina Haddad').getByRole('button', { name: /^Informer/ }).click(); const texte = await j.getByRole('textbox', { name: 'Message' }).inputValue(); expect(texte).not.toContain('Niveau inadapté'); expect(texte).toContain('nous ne pouvons pas proposer de place'); await envoye(j);
  await ligne(j, 'Mariam Diallo').getByRole('button', { name: 'Écrire' }).click(); await expect(j.getByRole('textbox', { name: 'Message' })).toHaveValue(/vous êtes accepté/); await envoye(j);
  await ligne(j, 'Mariam Diallo').getByRole('button', { name: 'Oui' }).click(); await ligne(j, 'Mariam Diallo').getByRole('button', { name: 'Envoyer le rappel de rentrée' }).click(); await expect(j.getByRole('textbox', { name: 'Message' })).toHaveValue(/lundi 1er mars à 9h30/); await envoye(j); await capture(j, '15-resultats');
  await j.goto('/'); await somme(j); await expect(j.locator('.totaux')).toContainText('1 / 20');
  await j.goto('/salesforce'); await expect(j.getByText('KO abandon').first()).toBeVisible(); await j.getByRole('button', { name: 'Non retenu' }).count(); await j.getByRole('button', { name: 'Niveau inadapté' }).click(); expect(await j.evaluate(() => navigator.clipboard.readText())).toBe('Niveau inadapté'); await capture(j, '16-salesforce');
  await j.goto('/bilan'); await expect(j.getByRole('heading', { name: 'Bilan' })).toBeVisible(); await j.screenshot({ path: 'captures/17-bilan.png', fullPage: true }); await j.goto('/prescripteurs'); await expect(j.locator('tbody tr').first()).toBeVisible(); await capture(j, '18-prescripteurs');
});

test('variable vide : envoi bloqué, avec ce qui manque', async () => {
  await sql("update public.sessions set telephone_equipe = '' where active"); await aller(j, '2027-02-09');
  const l = ligne(j, 'Salma Osman'); await l.getByRole('button', { name: 'Écrire à Salma Osman' }).click(); await j.getByLabel('Modèle').selectOption({ label: 'SMS après un appel sans réponse' });
  await expect(j.locator('dialog').getByRole('alert')).toContainText("le téléphone de l'équipe"); await expect(j.getByRole('button', { name: 'Oui, envoyé' })).toBeDisabled(); await j.keyboard.press('Escape'); await expect(j.locator('dialog[open]')).toHaveCount(0);
});

test('réglages, invitation d’un nouveau compte, téléphone', async ({ browser }) => {
  await t.goto('/reglages'); await t.getByLabel("Téléphone de l'équipe").fill('01 99 00 00 00'); await t.getByRole('button', { name: 'Enregistrer' }).click(); await expect(t.locator('.toast')).toContainText('Réglages enregistrés'); await capture(t, '19-reglages');
  await t.getByRole('link', { name: 'Comptes' }).click(); await sql("delete from auth.users where email = 'nouvelle@exemple.test'");
  await t.getByLabel('Prénom').fill('Nour'); await t.getByLabel('Mail', { exact: true }).fill('nouvelle@exemple.test'); await t.getByRole('button', { name: "Créer le lien d'invitation" }).click(); await t.getByRole('button', { name: 'Copier le lien' }).click();
  const lien = await t.evaluate(() => navigator.clipboard.readText()), n = await (await browser.newContext()).newPage(); await n.goto(lien); await n.getByRole('button', { name: 'Commencer' }).click(); await n.getByText('Je ne peux pas scanner').click();
  const { TOTP } = await import('otpauth'), cle = (await n.locator('[data-test=cle]').textContent())!; await n.getByLabel('Code à 6 chiffres').fill(new TOTP({ secret: cle }).generate()); await n.getByRole('button', { name: 'Valider' }).click(); await n.getByLabel('Choisissez un mot de passe').fill('Une phrase assez longue 2027'); await n.getByRole('button', { name: 'Enregistrer' }).click(); await expect(n.getByRole('navigation', { name: 'Menu principal' })).toBeVisible({ timeout: 15000 });
  await n.goto(lien); await n.getByRole('button', { name: 'Commencer' }).click(); await expect(n.getByText('Ce lien a déjà servi')).toBeVisible(); await n.context().close(); await sql("delete from auth.users where email = 'nouvelle@exemple.test'");
  const m = await browser.newContext({ storageState: await j.context().storageState(), viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }), p = await m.newPage(); await p.goto('/'); await expect(p.locator('.compteurs')).toBeVisible(); expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390); await p.screenshot({ path: 'captures/20-telephone.png' }); await m.close();
});

test('30 minutes sans activité : déconnexion', async () => {
  await h.evaluate(() => localStorage.setItem('triptik-activite', String(Date.now() - 31 * 60000)));
  await expect(h).toHaveURL(/connexion/, { timeout: 15000 }); await h.goto('/evaluations'); await expect(h).toHaveURL(/connexion/);
});

test('effacer les données de fin de session garde seulement le bilan', async () => {
  await t.goto('/reglages'); await sql("update public.environnement set decalage = make_interval(days => (date '2027-05-24' - (now() at time zone 'Europe/Paris')::date))"); await t.goto('/reglages#donnees');
  await expect(t.getByText('ses données personnelles sont à supprimer')).toBeVisible(); await t.getByLabel('Session').selectOption({ index: 1 }); await t.getByLabel('Écrivez « Session 4 » pour confirmer').fill('Session 4'); await t.getByRole('button', { name: 'Supprimer les données personnelles' }).click(); await expect(t.locator('.toast')).toContainText('Le bilan est conservé');
  expect((await sql('select count(*) n from public.candidats'))[0].n).toBe('0'); const b = JSON.stringify((await sql('select bilan from public.sessions where active'))[0]); expect(b).toContain('Inscrits'); expect(b).not.toMatch(/Tesfay|Diallo|\+33/);
  await t.goto('/bilan'); await expect(t.getByText('Inscrits').first()).toBeVisible();
});
