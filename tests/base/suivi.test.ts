// Droits du suivi social : Justine seule. Appels directs à la base, sans l'interface.
import { randomUUID as cle } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';
import { CLE, connecter, creerComptes, sql, URL_BASE, vider } from '../aide';

let tarik: SupabaseClient, justine: SupabaseClient, helene: SupabaseClient, aal1: SupabaseClient, groupe: string, dossier: string;
const anonyme = createClient(URL_BASE, CLE), TABLES = ['suivi_groupes', 'suivi_dossiers', 'suivi_demarches', 'suivi_evenements'];
const neuf = (x = {}) => ({ id: cle(), groupe_id: groupe, prenom: 'Test', nom: 'FICTIF', informe_le: '2027-01-05', ...x });

beforeAll(async () => {
  await vider(); await creerComptes();
  [tarik, justine, helene, aal1] = await Promise.all([connecter('tarik'), connecter('justine'), connecter('helene'), connecter('justine', false)]);
  groupe = (await sql("select id from public.suivi_groupes where nom = 'Session 3'"))[0].id;
  const d = neuf(); dossier = d.id;
  expect((await justine.from('suivi_dossiers').insert(d)).error).toBeNull();
  expect((await justine.from('suivi_demarches').insert({ id: cle(), dossier_id: dossier, code: 'rsa', titre: 'RSA' })).error).toBeNull();
  expect((await justine.from('suivi_evenements').insert({ id: cle(), dossier_id: dossier, type: 'note', quand: '2027-01-05T10:00:00Z', texte: 'essai' })).error).toBeNull();
}, 30000);

describe('qui lit et écrit', () => {
  it.each(TABLES)('%s : Justine oui ; Tarik, Hélène, sans double authentification et anonyme non', async (t) => {
    expect((await justine.from(t).select('*')).data!.length).toBeGreaterThan(0);
    for (const c of [tarik, helene, aal1, anonyme]) expect((await c.from(t).select('*')).data ?? []).toEqual([]);
  });
  it('personne d’autre ne crée, ne modifie ni ne supprime', async () => {
    for (const c of [tarik, helene, aal1, anonyme]) {
      expect((await c.from('suivi_dossiers').insert(neuf())).error).not.toBeNull();
      await c.from('suivi_dossiers').update({ nom: 'PIRATE' }).eq('id', dossier); await c.from('suivi_dossiers').delete().eq('id', dossier);
    }
    expect((await sql('select nom from public.suivi_dossiers where id = $1', [dossier]))[0].nom).toBe('FICTIF');
  });
  it('Tarik obtient des nombres, sans nom, et les petits nombres sont masqués', async () => {
    const { data, error } = await tarik.rpc('suivi_chiffres'); expect(error).toBeNull();
    expect(data.groupes.find((g: any) => g.nom === 'Session 3').actifs).toBe(1);
    expect(data.par_demarche).toEqual([{ code: 'rsa', dossiers: null }]);
    expect(JSON.stringify(data)).not.toMatch(/FICTIF|Test/);
    for (const c of [helene, aal1, anonyme]) expect((await c.rpc('suivi_chiffres')).error).not.toBeNull();
  });
  it('le journal lu par Tarik ne dit pas de qui il s’agit', async () => {
    const { data } = await tarik.from('journal').select('action, detail, candidat_id').like('action', 'Dossier de suivi%');
    expect(data!.length).toBeGreaterThan(0); expect(JSON.stringify(data)).not.toMatch(/FICTIF|Test/); expect(data!.every((x) => !x.candidat_id)).toBe(true);
  });
});

describe('lien avec Google', () => {
  it.each(['google_agendas', 'google_evenements'])('%s : aucun compte n’y accède, même le sien', async (t) => {
    const u = (await justine.auth.getUser()).data.user!.id;
    await sql("insert into public.google_agendas (profil_id, jeton) values ($1, 'chiffre-fictif') on conflict do nothing", [u]);
    for (const c of [justine, tarik, helene, aal1, anonyme]) {
      const l = await c.from(t).select('*'); expect(l.error?.code).toBe('42501');
      expect((await c.from(t).delete().eq('profil_id', u)).error).not.toBeNull(); expect((await c.from(t).insert({ profil_id: u })).error).not.toBeNull();
    }
  });
});

describe('ce qui est refusé', () => {
  const evt = (texte: string) => justine.from('suivi_evenements').insert({ id: cle(), dossier_id: dossier, type: 'note', quand: '2027-01-05T10:00:00Z', texte });
  it.each(['n° 2 85 05 59 512 123 45', '285055951212345', 'Sécu:1850559512123'])('numéro de sécurité sociale : %s', async (t) => expect((await evt(t)).error?.code).toBe('23514'));
  it.each(['Rappeler au 06 39 98 00 01', 'Demande 059012700012345678', 'RDV le 12/01/2027 à 14h30'])('texte normal accepté : %s', async (t) => expect((await evt(t)).error).toBeNull());
  it.each(['mdph', 'ame'])('démarche sensible jamais rattachée : %s', async (code) => expect((await justine.from('suivi_demarches').insert({ id: cle(), dossier_id: dossier, code, titre: 'x' })).error?.code).toBe('23514'));
  it('dossier sans date d’information', async () => { const { informe_le: _, ...d } = neuf(); expect((await justine.from('suivi_dossiers').insert(d)).error).not.toBeNull(); });
  it('un double envoi ne crée qu’un dossier', async () => { const d = neuf(); await justine.from('suivi_dossiers').insert(d); expect((await justine.from('suivi_dossiers').insert(d)).error?.code).toBe('23505'); });
  it('une modification sur une version dépassée ne passe pas', async () => {
    expect((await justine.from('suivi_dossiers').update({ email: 'a@exemple.test' }).eq('id', dossier).eq('version', 1).select()).data).toHaveLength(1);
    expect((await justine.from('suivi_dossiers').update({ email: 'b@exemple.test' }).eq('id', dossier).eq('version', 1).select()).data).toHaveLength(0);
  });
});

describe('durée de vie', () => {
  const contact = async (id: string) => (await sql('select dernier_contact::text c from public.suivi_dossiers where id = $1', [id]))[0].c;
  it('un appel met à jour le dernier contact, une note ou un rendez-vous à venir non', async () => {
    const d = neuf(); await justine.from('suivi_dossiers').insert(d); await sql("update public.suivi_dossiers set dernier_contact = '2020-01-01' where id = $1", [d.id]);
    const e = (type: string, quand: string, fait = true) => justine.from('suivi_evenements').insert({ id: cle(), dossier_id: d.id, type, quand, fait });
    await e('note', '2021-01-05T10:00:00Z'); await e('rdv', '2099-01-05T10:00:00Z', false); expect(await contact(d.id)).toBe('2020-01-01');
    await e('appel', '2021-02-05T10:00:00Z'); expect(await contact(d.id)).toBe('2021-02-05');
  });
  it('annuler ou supprimer un échange remet la vraie date, jamais avant l’ouverture du dossier', async () => {
    const d = neuf(), e1 = cle(), e2 = cle(); await justine.from('suivi_dossiers').insert(d);
    await sql("update public.suivi_dossiers set cree_le = '2020-01-01 09:00Z', dernier_contact = '2020-01-01' where id = $1", [d.id]);
    const e = async (id: string, type: string, quand: string, fait = true) => expect((await justine.from('suivi_evenements').insert({ id, dossier_id: d.id, type, quand, fait })).error).toBeNull();
    await e(e1, 'appel', '2021-02-05T10:00:00Z'); await e(e2, 'rdv', '2021-03-05T10:00:00Z', false); expect(await contact(d.id)).toBe('2021-02-05');
    await justine.from('suivi_evenements').update({ fait: true }).eq('id', e2); expect(await contact(d.id)).toBe('2021-03-05');
    await justine.from('suivi_evenements').update({ fait: false }).eq('id', e2); expect(await contact(d.id)).toBe('2021-02-05');
    await justine.from('suivi_evenements').delete().eq('id', e1); expect(await contact(d.id)).toBe('2020-01-01');
  });
  it('le délai de réponse reste vide sous 5 personnes', async () => {
    const delai = async () => (await tarik.rpc('suivi_chiffres')).data.delai_reponse, un = async () => { const d = neuf(); await justine.from('suivi_dossiers').insert(d); await sql("insert into public.suivi_demarches (dossier_id, code, titre, etat, deposee_le, finie_le) values ($1,'c2s','C2S','finie','2026-01-01','2026-01-11')", [d.id]); };
    for (let i = 0; i < 4; i++) await un(); expect(await delai()).toBeNull(); await un(); expect(await delai()).toBe(10);
  });
  it('la purge du recrutement garde le suivi ; l’effacement d’une personne efface aussi son suivi', async () => {
    const s = (await sql('select id from public.sessions where active'))[0].id, creer = async (nom: string) => (await sql("insert into public.candidats (session_id, prenom, nom) values ($1, 'Test', $2) returning id", [s, nom]))[0].id;
    const a = await creer('GARDE'), b = await creer('EFFACE'), da = neuf({ candidat_id: a }), db = neuf({ candidat_id: b });
    for (const d of [da, db]) expect((await justine.from('suivi_dossiers').insert(d)).error).toBeNull();
    expect((await tarik.rpc('supprimer_personne', { p_candidat: b })).error).toBeNull(); expect(await sql('select 1 from public.suivi_dossiers where id = $1', [db.id])).toHaveLength(0);
    expect((await tarik.rpc('purger_session', { p_session: s, p_bilan: {} })).error).toBeNull();
    expect((await sql('select candidat_id from public.suivi_dossiers where id = $1', [da.id]))[0].candidat_id).toBeNull();
  });
  it('supprimer un dossier supprime tout son contenu', async () => {
    expect((await justine.from('suivi_dossiers').delete().eq('id', dossier)).error).toBeNull();
    expect(await sql('select 1 from public.suivi_demarches where dossier_id = $1 union all select 1 from public.suivi_evenements where dossier_id = $1', [dossier])).toHaveLength(0);
  });
});
