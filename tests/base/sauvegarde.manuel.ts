// Test complet de la sauvegarde sur la base locale, qu’il remet à zéro : npm run test:sauvegarde
import { execSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { analyser, associer, lireCsv, preparerEnvoi } from '../../src/lib/import';
import { connecter, creerComptes, sql, vider } from '../aide';

const f = join(tmpdir(), `triptik-test-${process.pid}.enc`), env = { ...process.env, DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres', CLE_SAUVEGARDE: 'cle-fictive-de-test', SUPABASE_INTERNAL_IMAGE_REGISTRY: 'docker.io' };
async function empreintes() {
  const t = await sql("select schemaname s, tablename t from pg_tables where schemaname = 'public' or (schemaname = 'auth' and tablename in ('users','identities','mfa_factors')) order by 1, 2"), r: Record<string, string> = {};
  for (const { s, t: n } of t) { const x = (await sql(`select count(*) n, md5(coalesce(string_agg(to_jsonb(q)::text, '|' order by to_jsonb(q)::text), '')) h from ${s}.${n} q`))[0]; r[`${s}.${n}`] = `${x.n} ${x.h}`; }
  return r;
}
test('sauvegarder, repartir de zéro, restaurer', async () => {
  await vider(); await creerComptes();
  const j = await connecter('justine'), s = (await sql('select id, date_rentree::text d from public.sessions where active'))[0], csv = lireCsv(readFileSync('exemple-tally.csv', 'utf8'));
  const r = await j.rpc('importer', { p_session: s.id, p_lignes: preparerEnvoi(analyser(csv, associer(csv.entetes, {}), s.d, []), new Set()) });
  expect(r.error).toBeNull();
  const c = (await sql('select id, version from public.candidats limit 1'))[0];
  expect((await j.rpc('agir', { p_candidat: c.id, p_version: c.version, p_action: 'appel', p: { resultat: 'ne_repond_pas' }, p_cle: crypto.randomUUID() })).error).toBeNull();
  const avant = await empreintes();
  execSync(`scripts/sauvegarde.sh ${f}`, { env });
  expect(readFileSync(f).subarray(0, 8).toString()).toBe('Salted__'); expect(readFileSync(f).includes('Tesfay')).toBe(false);
  expect(() => execSync(`scripts/restaurer.sh ${f}`, { env, stdio: 'pipe' })).toThrow(/pas vide/);
  execSync('npx supabase db reset', { env, stdio: 'pipe' });
  expect((await sql('select count(*) n from auth.users'))[0].n).toBe('0');
  console.log(execSync(`scripts/restaurer.sh ${f}`, { env }).toString().trim());
  expect(await empreintes()).toEqual(avant);
  const j2 = await connecter('justine'); expect((await j2.from('candidats').select('id')).data!.length).toBeGreaterThan(30);
  const c2 = (await sql('select version from public.candidats where id = $1', [c.id]))[0]; expect((await j2.rpc('agir', { p_candidat: c.id, p_version: c2.version, p_action: 'note', p: { note: 'après restauration' }, p_cle: crypto.randomUUID() })).error).toBeNull();
  rmSync(f);
}, 110000);
