// Appels directs à la base, sans passer par l'interface.
import { randomUUID as cle } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';
import { CLE, connecter, creerComptes, maitre, sql, URL_BASE, vider } from '../aide';

let tarik: SupabaseClient, justine: SupabaseClient, helene: SupabaseClient, aal1: SupabaseClient, session: string, creneaux: string[];
const anonyme = createClient(URL_BASE, CLE);
const ligne = (nom: string, tel: string, x = {}) => ({ tally_id: null, inscrit_le: null, civilite: '', nom, prenom: 'Test', telephone: tel, email: '', ville: '', dossier_a_verifier: false,
  prescripteur: { structure: 'CCAS', nom: 'Petit', prenom: 'Nadia', telephone: '+33639981201', email: 'n@exemple.test' }, referent: null, ...x });
const importer = (c: SupabaseClient, l: object[]) => c.rpc('importer', { p_session: session, p_lignes: l });
const cand = async (nom: string): Promise<any> => (await sql('select * from public.candidats where nom = $1', [nom]))[0];
const agir = async (c: SupabaseClient, nom: string, action: string, p: object, k = cle(), v?: number) => { const x = await cand(nom); return c.rpc('agir', { p_candidat: x.id, p_version: v ?? x.version, p_action: action, p, p_cle: k }); };
const TABLES_CONTACTS = ['candidats', 'contacts', 'prescripteurs', 'salesforce_lignes', 'modeles', 'correspondances'];

beforeAll(async () => {
  await vider(); await creerComptes();
  [tarik, justine, helene, aal1] = await Promise.all([connecter('tarik'), connecter('justine'), connecter('helene'), connecter('justine', false)]);
  session = (await sql('select id from public.sessions where active'))[0].id;
  creneaux = (await sql('select id from public.creneaux order by debut')).map((x) => x.id);
  const { error } = await importer(justine, ['A', 'B', 'C', 'D', 'E'].map((n, i) => ligne(n, `+3363998000${i}`)));
  expect(error).toBeNull();
}, 30000);

describe('lecture', () => {
  it.each(TABLES_CONTACTS)('%s : Justine et Tarik oui, les autres non', async (t) => {
    if (t === 'salesforce_lignes' || t === 'contacts') await agir(justine, 'E', 'appel', { resultat: 'ne_repond_pas' });
    if (t === 'correspondances') await justine.from(t).upsert({ champ: 'ville', colonne: 'commune' });
    for (const c of [justine, tarik]) expect((await c.from(t).select('*')).data!.length).toBeGreaterThan(0);
    for (const c of [helene, aal1, anonyme]) expect((await c.from(t).select('*')).data ?? []).toEqual([]);
  });
  it('sans double authentification ni connexion : rien du tout', async () => {
    for (const t of ['profils', 'sessions', 'creneaux', 'evaluations', 'environnement'])
      for (const c of [aal1, anonyme]) expect((await c.from(t).select('*')).data ?? []).toEqual([]);
    for (const c of [aal1, anonyme]) expect((await c.rpc('candidats_convoques')).error).not.toBeNull();
  });
  it("l'état d'avant, dans le journal, n'est lisible par personne", async () => { expect((await tarik.from('journal').select('avant')).error).not.toBeNull(); });
});

describe('écriture', () => {
  it('aucune écriture directe sur les candidats, même par Tarik', async () => {
    for (const c of [tarik, justine, helene, aal1, anonyme]) {
      expect((await c.from('candidats').update({ note: 'x' }).eq('nom', 'A')).error).not.toBeNull();
      expect((await c.from('candidats').delete().eq('nom', 'A')).error).not.toBeNull();
      expect((await c.from('evaluations').insert({ candidat_id: cle(), session_id: session })).error).not.toBeNull();
      expect((await c.from('profils').update({ role: 'admin' }).neq('prenom', '')).error).not.toBeNull();
    }
  });
  it('Hélène, aal1 et anonyme ne peuvent appeler aucune action de contact', async () => {
    for (const c of [helene, aal1, anonyme]) {
      expect((await agir(c, 'A', 'appel', { resultat: 'ne_repond_pas' })).error).not.toBeNull();
      expect((await importer(c, [ligne('Z', '')])).error).not.toBeNull();
      expect((await c.rpc('supprimer_personne', { p_candidat: (await cand('A')).id })).error).not.toBeNull();
      expect((await c.rpc('valider_comite', { p_session: session })).error).not.toBeNull();
      expect((await c.rpc('maj_envoi', { p_contact: cle(), p_id_externe: '', p_statut: 'recu' })).error).not.toBeNull();
    }
  });
  it('réglages : Tarik seulement', async () => {
    for (const c of [justine, helene, aal1]) {
      expect((await c.from('sessions').update({ adresse: 'x' }).eq('id', session).select()).data ?? []).toEqual([]);
      expect((await c.from('creneaux').insert({ session_id: session, debut: '2027-02-20T08:00:00Z', places: 1 })).error).not.toBeNull();
      expect((await c.rpc('purger_session', { p_session: session, p_bilan: {} })).error).not.toBeNull();
    }
    expect((await tarik.from('sessions').update({ signataire: 'Justine' }).eq('id', session).select()).data).toHaveLength(1);
  });
  it('compte désactivé : accès coupé tout de suite', async () => {
    await sql("update public.profils set actif = false where prenom = 'Hélène'");
    expect((await helene.from('sessions').select('*')).data).toEqual([]);
    await sql("update public.profils set actif = true where prenom = 'Hélène'");
  });
});

describe('import', () => {
  it.each(['nationalite', 'date_naissance', 'statut_administratif', 'adresse', 'document', 'raison'])('refuse la colonne « %s »', async (k) => {
    const { error } = await importer(justine, [ligne('Interdit', '+33639980055', { [k]: 'secret' })]);
    expect(error?.message).toBe('DONNEE_REFUSEE'); expect(await cand('Interdit')).toBeUndefined();
  });
  it('refuse aussi un champ caché dans le prescripteur', async () => { expect((await importer(justine, [ligne('I', '', { prescripteur: { nom: 'x', nationalite: 'y' } })])).error?.message).toBe('DONNEE_REFUSEE'); });
  it('réimporter ne crée rien et ne change rien', async () => {
    await agir(justine, 'A', 'note', { note: 'travail de Justine' });
    const { data } = await importer(justine, ['A', 'B', 'C', 'D', 'E'].map((n, i) => ligne(n, `+3363998000${i}`)));
    expect(data).toEqual({ ajoutes: 0, ignores: 5 }); expect((await cand('A')).note).toBe('travail de Justine');
    expect(await sql('select 1 from public.prescripteurs')).toHaveLength(1);
  });
});

describe('actions', () => {
  it('double clic : une seule action', async () => {
    const k = cle(), v = (await cand('B')).version;
    const r = await Promise.all([agir(justine, 'B', 'appel', { resultat: 'ne_repond_pas' }, k, v), agir(justine, 'B', 'appel', { resultat: 'ne_repond_pas' }, k, v)]);
    // Le second clic retrouve la première action, ou tombe sur la version déjà avancée : jamais deux appels.
    expect(r.some((x) => !x.error)).toBe(true);
    expect(await sql('select 1 from public.contacts where candidat_id = $1', [(await cand('B')).id])).toHaveLength(1);
  });
  it("deux collègues en même temps : le second est prévenu, rien n'est écrasé", async () => {
    const v = (await cand('B')).version;
    expect((await agir(justine, 'B', 'note', { note: 'un' }, cle(), v)).error).toBeNull();
    expect((await agir(tarik, 'B', 'note', { note: 'deux' }, cle(), v)).error?.message).toBe('CONFLIT');
    expect((await cand('B')).note).toBe('un');
  });
  it('« Ne plus contacter » bloque les messages, un fixe refuse le SMS', async () => {
    const x = await cand('C'), msg = (c: { id: string; version: number }, canal = 'sms') => justine.rpc('enregistrer_message', { p_candidats: [{ id: c.id, version: c.version }], p_cible: 'candidat', p_prescripteur: null, p_canal: canal, p_modele: 'relance', p_texte: 'Bonjour', p_cle: cle(), p_connecte: false });
    expect((await msg(x)).error).toBeNull();
    await agir(justine, 'C', 'ne_plus_contacter', { valeur: true });
    expect((await msg(await cand('C'))).error?.message).toBe('NE_PLUS_CONTACTER');
    await agir(justine, 'D', 'coordonnees', { telephone: '+33199003344' });
    expect((await msg(await cand('D'))).error?.message).toBe('PAS_DE_MOBILE');
  });
  it('annuler rend la fiche exactement comme avant, deux fois de suite', async () => {
    const avant = await cand('A');
    const a = await agir(justine, 'A', 'appel', { resultat: 'ne_repond_pas' }), b = await agir(justine, 'A', 'appel', { resultat: 'pas_interesse', motif: 'Report' });
    expect((await cand('A')).etape).toBe('sorti');
    expect((await justine.rpc('annuler', { p_journal: a.data.journal })).error?.message).toBe('CONFLIT');
    expect((await justine.rpc('annuler', { p_journal: b.data.journal })).error).toBeNull();
    expect((await justine.rpc('annuler', { p_journal: a.data.journal })).error).toBeNull();
    const apres = await cand('A');
    expect({ ...apres, version: 0 }).toEqual({ ...avant, version: 0 });
    expect(await sql('select 1 from public.salesforce_lignes where candidat_id = $1', [avant.id])).toHaveLength(0);
  });
  it('créneau complet : refusé', async () => {
    await sql('update public.creneaux set places = 1 where id = $1', [creneaux[0]]);
    expect((await agir(justine, 'A', 'appel', { resultat: 'disponible', creneau_id: creneaux[0] })).error).toBeNull();
    expect((await agir(justine, 'B', 'appel', { resultat: 'disponible', creneau_id: creneaux[0] })).error?.message).toBe('CRENEAU_COMPLET');
    expect((await agir(justine, 'B', 'appel', { resultat: 'disponible', creneau_id: creneaux[1] })).error).toBeNull();
  });
});

describe('évaluation et comité', () => {
  const evaluer = async (c: SupabaseClient, nom: string, p: object) => { const x = await cand(nom), e = (await sql('select version from public.evaluations where candidat_id = $1', [x.id]))[0]; return c.rpc('enregistrer_evaluation', { p_candidat: x.id, p_version: e?.version ?? 1, p, p_cle: cle() }); };
  it('Hélène voit les convoqués sans leur téléphone, et eux seulement', async () => {
    const { data } = await helene.rpc('candidats_convoques');
    expect(data.map((x: { nom: string }) => x.nom).sort()).toEqual(['A', 'B']);
    expect(JSON.stringify(data)).not.toMatch(/\+33|telephone|email|note|motif_sortie":"/);
  });
  it('Hélène note un présent et un absent ; pas un non-convoqué', async () => {
    expect((await evaluer(helene, 'A', { presence: 'present', fr_po: 'a11' })).error).toBeNull();
    expect((await evaluer(helene, 'B', { presence: 'absent' })).error).toBeNull();
    expect((await evaluer(helene, 'E', { presence: 'present' })).error?.message).toBe('ACTION_IMPOSSIBLE');
    expect([(await cand('A')).etape, (await cand('B')).etape, (await cand('B')).creneau_id]).toEqual(['evalue', 'a_rappeler', null]);
  });
  it('Hélène ne décide pas ; « Non retenu » exige un motif ; la validation avance les étapes', async () => {
    const id = (await cand('A')).id, v = async () => (await sql('select version from public.evaluations where candidat_id = $1', [id]))[0].version;
    expect((await helene.rpc('placer', { p_candidat: id, p_version: await v(), p_decision: 'a1', p_motif: null })).error).not.toBeNull();
    expect((await justine.rpc('placer', { p_candidat: id, p_version: await v(), p_decision: 'non_retenu', p_motif: '' })).error?.message).toBe('MOTIF_MANQUANT');
    expect((await justine.rpc('placer', { p_candidat: id, p_version: await v(), p_decision: 'a11', p_motif: null })).error).toBeNull();
    expect((await justine.rpc('valider_comite', { p_session: session })).data).toBe(1);
    expect((await cand('A')).etape).toBe('integre');
    expect(await sql("select 1 from public.contacts where candidat_id = $1 and canal in ('sms','mail')", [id])).toHaveLength(0);
  });
});

describe('effacement', () => {
  it("supprime une personne à sa demande, partout", async () => {
    const x = await cand('E');
    expect((await justine.rpc('supprimer_personne', { p_candidat: x.id })).error).toBeNull();
    for (const t of ['contacts', 'journal', 'salesforce_lignes', 'evaluations']) expect(await sql(`select 1 from public.${t} where candidat_id = $1`, [x.id])).toHaveLength(0);
  });
  it('fin de session : il ne reste que le bilan', async () => {
    expect((await tarik.rpc('purger_session', { p_session: session, p_bilan: { entonnoir: [] } })).error).toBeNull();
    for (const t of ['candidats', 'contacts', 'prescripteurs', 'evaluations', 'salesforce_lignes']) expect(await sql(`select 1 from public.${t}`)).toHaveLength(0);
    expect(await sql('select avant from public.journal where avant is not null')).toHaveLength(0);
    expect((await importer(justine, [ligne('Z', '')])).error?.message).toBe('SESSION_INCONNUE');
  });
  it("la date simulée est impossible sur la base réelle", async () => {
    await sql("update public.environnement set type = 'reel'");
    expect((await tarik.rpc('regler_horloge', { p_jours: 3 })).error).not.toBeNull();
    await vider();
  });
});

describe('test sans code du téléphone', () => {
  it('allumé sur le test : le mot de passe suffit, les rôles et les inconnus ne changent pas', async () => {
    await vider(); await sql('update public.environnement set sans_code = true');
    expect((await aal1.from('profils').select('id')).data).toHaveLength(4);
    expect((await aal1.from('modeles').select('cle')).data!.length).toBeGreaterThan(0);
    expect((await (await connecter('helene', false)).from('modeles').select('cle')).data ?? []).toEqual([]);
    expect((await (await connecter('tarik', false)).from('suivi_dossiers').select('id')).data ?? []).toEqual([]);
    expect((await anonyme.from('profils').select('id')).data ?? []).toEqual([]);
    expect((await aal1.from('environnement').update({ sans_code: false }).eq('id', 1)).error).not.toBeNull();
  });
  it('impossible sur le réel, et éteint par défaut', async () => {
    await expect(sql("update public.environnement set type = 'reel', decalage = '0', sans_code = true")).rejects.toThrow(/sans_code_test_seulement/);
    await vider();
    expect((await aal1.from('profils').select('id')).data ?? []).toEqual([]);
  });
});
void maitre;
