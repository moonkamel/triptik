// Comptes de test (base locale uniquement).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as OTPAuth from 'otpauth';
import pg from 'pg';

if (existsSync('.env.local')) for (const l of readFileSync('.env.local', 'utf8').split('\n')) { const m = l.match(/^(\w+)=(.*)$/); if (m) process.env[m[1]] ??= m[2]; }
export const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL!, CLE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
if (!/127\.0\.0\.1|localhost/.test(URL_BASE)) throw new Error('Ces tests ne tournent que sur une base locale.');
const options = { auth: { persistSession: false, autoRefreshToken: false } };
export const maitre = createClient(URL_BASE, process.env.SUPABASE_SECRET_KEY!, options);
export const MDP = 'Motdepasse-fictif-2027';
export const COMPTES = [['tarik', 'Tarik', 'admin'], ['justine', 'Justine', 'accompagnement'], ['helene', 'Hélène', 'formateur'], ['ryad', 'Ryad', 'formateur']] as const;
export type Nom = (typeof COMPTES)[number][0];
export const email = (n: Nom) => `${n}@exemple.test`;
const FICHIER = 'node_modules/.triptik-totp.json';
export const secrets = (): Record<string, string> => JSON.parse(readFileSync(FICHIER, 'utf8'));
export const code = (n: Nom) => new OTPAuth.TOTP({ secret: secrets()[n], digits: 6, period: 30 }).generate();

export async function sql<T extends pg.QueryResultRow = pg.QueryResultRow>(q: string, p: unknown[] = []): Promise<T[]> {
  const c = new pg.Client('postgresql://postgres:postgres@127.0.0.1:54322/postgres');
  await c.connect();
  try { return (await c.query<T>(q, p)).rows; } finally { await c.end(); }
}
/** Vide les données de la session de test et remet les réglages de départ. */
export async function vider() {
  await sql(`delete from public.suivi_dossiers; delete from public.candidats; delete from public.prescripteurs; delete from public.journal; delete from public.correspondances;
    update public.sessions set telephone_equipe = '+33199000000', mode_envoi = 'manuel', whatsapp = false, sms_economique = false, bilan = null, purgee_le = null, active = true where nom = 'Session 4';
    update public.creneaux set places = 8; update public.environnement set type = 'test', decalage = '0', sans_code = false;`);
}
export async function creerComptes() {
  const s: Record<string, string> = {};
  for (const [n, prenom, role] of COMPTES) {
    await sql('delete from auth.users where email = $1', [email(n)]);
    const { data, error } = await maitre.auth.admin.createUser({ email: email(n), password: MDP, email_confirm: true });
    if (error) throw error;
    await sql('insert into public.profils (id, prenom, role) values ($1, $2, $3)', [data.user.id, prenom, role]);
    const c = createClient(URL_BASE, CLE, options);
    await c.auth.signInWithPassword({ email: email(n), password: MDP });
    const f = await c.auth.mfa.enroll({ factorType: 'totp' });
    if (f.error) throw f.error;
    s[n] = f.data.totp.secret;
    const v = await c.auth.mfa.challengeAndVerify({ factorId: f.data.id, code: new OTPAuth.TOTP({ secret: s[n] }).generate() });
    if (v.error) throw v.error;
  }
  writeFileSync(FICHIER, JSON.stringify(s));
}
/** Connexion complète (aal2), ou mot de passe seul (aal1). */
export async function connecter(n: Nom, mfa = true): Promise<SupabaseClient> {
  const c = createClient(URL_BASE, CLE, options);
  const { data, error } = await c.auth.signInWithPassword({ email: email(n), password: MDP });
  if (error) throw error;
  if (mfa) { const v = await c.auth.mfa.challengeAndVerify({ factorId: data.user.factors![0].id, code: code(n) }); if (v.error) throw v.error; }
  return c;
}
