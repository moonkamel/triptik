// Lien de dépôt : qui crée, qui envoie, qui lit. Appels directs à la base.
import { createHash, randomUUID as cle } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CLE, connecter, creerComptes, maitre, sql, URL_BASE, vider } from '../aide';

let tarik: SupabaseClient, justine: SupabaseClient, helene: SupabaseClient, aal1: SupabaseClient, dossier: string, autre: string, x: string, y: string, e: string;
const anonyme = createClient(URL_BASE, CLE), neuve = () => createHash('sha256').update(cle()).digest('hex');
const creer = (c: SupabaseClient, p: object = {}) => c.rpc('lien_creer', { p_dossier: dossier, p_empreinte: neuve(), p_pieces: [{ x, p: 'p0', t: 'Titre' }], p_jours: 7, ...p });
const envoyer = (p: object = {}, c: SupabaseClient = maitre) => c.rpc('depot_ajouter', { p_empreinte: e, p_id: cle(), p_rang: 0, p_type: 'image/jpeg', p_taille: 5, p_contenu: Buffer.from('chiffre').toString('base64'), ...p });
const COLONNES = 'id, dossier_id, titre, valide, efface_le';

beforeAll(async () => {
  await vider(); await creerComptes(); [tarik, justine, helene, aal1] = await Promise.all([connecter('tarik'), connecter('justine'), connecter('helene'), connecter('justine', false)]);
  const g = (await sql('select id from public.suivi_groupes limit 1'))[0].id; [dossier, autre, x, y] = [cle(), cle(), cle(), cle()];
  for (const [i, d] of [[dossier, x], [autre, y]]) { await sql("insert into public.suivi_dossiers (id, groupe_id, prenom, nom, informe_le) values ($1,$2,'Test','FICTIF','2027-01-05')", [i, g]); await sql("insert into public.suivi_demarches (id, dossier_id, code, titre) values ($1,$2,'rsa','RSA')", [d, i]); }
}, 30000);
beforeEach(async () => { e = neuve(); expect((await creer(justine, { p_empreinte: e })).error).toBeNull(); });

describe('créer et couper', () => {
  it('Justine seulement', async () => { for (const c of [tarik, helene, aal1, anonyme]) { expect((await creer(c)).error).not.toBeNull(); expect((await c.rpc('lien_couper', { p_dossier: dossier })).error).not.toBeNull(); } });
  it('un nouveau lien coupe l’ancien', async () => { await creer(justine); expect((await maitre.rpc('depot_lire', { p_empreinte: e })).data).toBeNull(); expect((await envoyer()).data).toBe('LIEN_EXPIRE'); });
  it.each([['15 jours', { p_jours: 15 }], ['liste vide', { p_pieces: [] }], ['numéro de sécurité sociale', { p_pieces: [{ x: null, p: '', t: '2 85 05 59 512 123 45' }] }], ['texte absent', { p_pieces: [{ x: null, p: '' }] }]])('refusé : %s', async (_, p) => expect((await creer(justine, p)).error).not.toBeNull());
  it('refusé : la démarche d’une autre personne', async () => expect((await creer(justine, { p_pieces: [{ x: y, p: 'p0', t: 'Titre' }] })).error).not.toBeNull());
});
describe('envoyer', () => {
  it('le serveur seul, et jamais plus que la liste', async () => {
    for (const c of [justine, tarik, helene, aal1, anonyme]) { expect((await envoyer({}, c)).error).not.toBeNull(); expect((await c.rpc('depot_lire', { p_empreinte: e })).error).not.toBeNull(); expect((await c.rpc('depot_menage')).error).not.toBeNull(); }
    expect((await envoyer({ p_rang: 1 })).data).toBe('DONNEE_REFUSEE'); expect((await envoyer({ p_rang: -1 })).data).toBe('DONNEE_REFUSEE'); expect((await envoyer({ p_type: 'text/html' })).error).not.toBeNull();
  });
  it('le même envoi deux fois compte une fois, et la limite est de 30', async () => {
    const p_id = cle(); expect((await envoyer({ p_id })).data).toBe('OK'); expect((await envoyer({ p_id })).data).toBe('OK'); const l = (await maitre.rpc('depot_lire', { p_empreinte: e })).data; expect(l.pieces).toEqual([{ t: 'Titre', n: 1 }]); expect(JSON.stringify(l)).not.toMatch(/FICTIF|Test/);
    const r = await Promise.all(Array.from({ length: 32 }, () => envoyer())); expect(r.filter((k) => k.data === 'OK')).toHaveLength(29); expect(r.filter((k) => k.data === 'TROP')).toHaveLength(3);
  });
  it('lien expiré, coupé, ou dossier clos : refusé', async () => {
    await sql("update public.suivi_dossiers set statut = 'clos' where id = $1", [dossier]); expect((await envoyer()).data).toBe('LIEN_EXPIRE'); await sql("update public.suivi_dossiers set statut = 'actif' where id = $1", [dossier]); expect((await envoyer()).data).toBe('OK');
    await sql("update public.suivi_liens set expire_le = public.maintenant() - interval '1 second' where empreinte = $1", [e]); expect((await envoyer()).data).toBe('LIEN_EXPIRE');
  });
});
describe('lire et effacer', () => {
  it('Justine voit la liste ; personne d’autre ; ni contenu ni empreinte', async () => {
    const p_id = cle(); await envoyer({ p_id }); expect((await justine.from('suivi_documents').select(COLONNES).eq('id', p_id)).data).toHaveLength(1);
    for (const c of [tarik, helene, aal1, anonyme]) { expect((await c.from('suivi_documents').select(COLONNES)).data ?? []).toEqual([]); expect((await c.from('suivi_liens').select('id')).data ?? []).toEqual([]); expect((await c.rpc('document_ouvrir', { p_id })).error).not.toBeNull(); await c.from('suivi_documents').delete().eq('id', p_id); }
    expect((await justine.from('suivi_documents').select('contenu')).error?.code).toBe('42501'); expect((await justine.from('suivi_liens').select('empreinte')).error?.code).toBe('42501'); expect((await justine.from('suivi_documents').update({ efface_le: '2099-01-01' }).eq('id', p_id)).error).not.toBeNull();
    expect((await justine.rpc('document_ouvrir', { p_id })).data.dossier).toBe(dossier); expect((await sql("select detail, action from public.journal where action = 'Document ouvert'")).length).toBe(1);
  });
  it('effacé après 90 jours, sauf si on le garde', async () => {
    const [a, b] = [cle(), cle()]; await envoyer({ p_id: a }); await envoyer({ p_id: b }); await sql("update public.suivi_documents set efface_le = (public.maintenant() at time zone 'Europe/Paris')::date + 1 where id = $1", [b]); expect((await justine.rpc('document_garder', { p_id: b })).error).toBeNull();
    await sql("update public.suivi_documents set efface_le = (public.maintenant() at time zone 'Europe/Paris')::date where id = $1", [a]); expect((await justine.from('suivi_documents').select('id').eq('id', a)).data).toEqual([]); expect((await justine.rpc('document_ouvrir', { p_id: a })).data).toBeNull();
    await maitre.rpc('depot_menage'); expect((await sql('select id from public.suivi_documents where id = any($1)', [[a, b]])).map((k) => k.id)).toEqual([b]);
  });
  it('supprimer le dossier efface les papiers', async () => { await envoyer(); await justine.from('suivi_dossiers').delete().eq('id', dossier); expect((await sql('select count(*) n from public.suivi_documents where dossier_id = $1', [dossier]))[0].n).toBe('0'); await sql("insert into public.suivi_dossiers (id, groupe_id, prenom, nom, informe_le) select $1, groupe_id, prenom, nom, informe_le from public.suivi_dossiers limit 1", [dossier]); });
});
