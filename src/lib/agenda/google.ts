import 'server-only';
import { createHash } from 'node:crypto';
import { cleValable } from './coffre';
import type { Distant } from './accorder';

/** Droit le plus étroit : uniquement les agendas créés par Triptik. Les autres agendas restent invisibles. */
const DROIT = 'https://www.googleapis.com/auth/calendar.app.created';
// Pour les tests automatiques : un faux Google, accepté seulement sur cet ordinateur.
const simule = () => { const u = process.env.GOOGLE_SIMULE; return u && /^http:\/\/127\.0\.0\.1:\d+$/.test(u) ? u : null; };
const URLS = () => { const s = simule(); return s ? { accord: s + '/accord', jeton: s + '/jeton', revoquer: s + '/revoquer', api: s + '/calendar/v3' }
  : { accord: 'https://accounts.google.com/o/oauth2/v2/auth', jeton: 'https://oauth2.googleapis.com/token', revoquer: 'https://oauth2.googleapis.com/revoke', api: 'https://www.googleapis.com/calendar/v3' }; };

export const configure = () => !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET && cleValable();
/** Jamais de détail Google dans l'erreur : il pourrait contenir une donnée. */
export class ErreurGoogle extends Error { constructor(readonly code: 'A_RELIER' | 'ABSENT' | 'INDISPONIBLE') { super(code); } }

export function lienAccord(retour: string, etat: string, verif: string): string {
  return `${URLS().accord}?${new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: retour, response_type: 'code', scope: DROIT, access_type: 'offline', prompt: 'consent', state: etat,
    code_challenge: createHash('sha256').update(verif).digest('base64url'), code_challenge_method: 'S256' })}`;
}
async function jeton(corps: Record<string, string>) {
  let r: Response;
  try { r = await fetch(URLS().jeton, { method: 'POST', body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, ...corps }), signal: AbortSignal.timeout(10000), cache: 'no-store' }); } catch { throw new ErreurGoogle('INDISPONIBLE'); }
  const j = await r.json().catch(() => ({})) as { access_token?: string; refresh_token?: string; scope?: string; error?: string };
  if (j.error === 'invalid_grant') throw new ErreurGoogle('A_RELIER');
  if (!r.ok || !j.access_token) throw new ErreurGoogle('INDISPONIBLE');
  return j;
}
/** Échange le code reçu contre un accès durable. Refusé si la case du droit demandé n'a pas été cochée. */
export async function echanger(code: string, retour: string, verif: string): Promise<string> {
  const j = await jeton({ grant_type: 'authorization_code', code, redirect_uri: retour, code_verifier: verif });
  if (!j.refresh_token || !j.scope?.split(' ').includes(DROIT)) { if (j.access_token) await revoquer(j.access_token); throw new ErreurGoogle('A_RELIER'); }
  return j.refresh_token;
}
export const acces = async (durable: string) => (await jeton({ grant_type: 'refresh_token', refresh_token: durable })).access_token!;
export const revoquer = async (t: string) => { try { await fetch(URLS().revoquer, { method: 'POST', body: new URLSearchParams({ token: t }), signal: AbortSignal.timeout(8000) }); } catch { /* L'accès peut aussi se retirer depuis le compte Google. */ } };

async function appel<T>(a: string, methode: string, chemin: string, corps?: object, essai = 0): Promise<T> {
  let r: Response;
  try { r = await fetch(URLS().api + chemin, { method: methode, headers: { Authorization: `Bearer ${a}`, ...(corps && { 'Content-Type': 'application/json' }) }, body: corps && JSON.stringify(corps), signal: AbortSignal.timeout(10000), cache: 'no-store' }); } catch { throw new ErreurGoogle('INDISPONIBLE'); }
  if (r.status === 401) throw new ErreurGoogle('A_RELIER');
  if (r.status === 404 || r.status === 410) throw new ErreurGoogle('ABSENT');
  if ((r.status === 403 || r.status === 429 || r.status >= 500) && essai < 2) { await new Promise((f) => setTimeout(f, 500 * 2 ** essai + Math.random() * 300)); return appel(a, methode, chemin, corps, essai + 1); }
  if (!r.ok) throw new ErreurGoogle('INDISPONIBLE');
  return (r.status === 204 ? null : await r.json()) as T;
}
const c = encodeURIComponent, idGoogle = (id: string) => id.replaceAll('-', '');
export const creerCalendrier = async (a: string) => (await appel<{ id: string }>(a, 'POST', '/calendars', { summary: 'Triptik', description: 'Rempli par Triptik. Vous pouvez y déplacer vos rendez-vous. Ne partagez pas cet agenda.', timeZone: 'Europe/Paris' })).id;
export const supprimerCalendrier = (a: string, cal: string) => appel(a, 'DELETE', `/calendars/${c(cal)}`).catch((e) => { if (e.code !== 'ABSENT') throw e; });

interface Recu { id: string; status?: string; start?: { dateTime?: string; date?: string } }
const lu = (e: Recu): Distant => (e.status === 'cancelled' ? null : e.start?.dateTime ? { quand: new Date(e.start.dateTime).toISOString() } : e.start?.date ? { jour: e.start.date } : null);
/** Lit seulement les dates : ni titre, ni description, ni lieu ne sont demandés à Google. */
export async function lireDates(a: string, cal: string, depuis: string): Promise<Map<string, Distant>> {
  const r = new Map<string, Distant>(); let page = '';
  do {
    const p: { items?: Recu[]; nextPageToken?: string } = await appel(a, 'GET', `/calendars/${c(cal)}/events?${new URLSearchParams({ timeMin: depuis, maxResults: '2500', singleEvents: 'true', fields: 'nextPageToken,items(id,status,start)', ...(page && { pageToken: page }) })}`);
    for (const e of p.items ?? []) r.set(e.id, lu(e));
    page = p.nextPageToken ?? '';
  } while (page);
  return r;
}
export const lireDate = (a: string, cal: string, id: string) => appel<Recu>(a, 'GET', `/calendars/${c(cal)}/events/${idGoogle(id)}?fields=id,status,start`).then(lu, (e) => { if (e.code === 'ABSENT') return null; throw e; });
/** Crée, met à jour ou rétablit, sans toucher aux couleurs ni aux rappels choisis dans Google. Personne n'est invité : Google n'envoie donc aucun message. */
export async function ecrire(a: string, cal: string, e: { id: string; quand: string; titre: string }) {
  const debut = new Date(e.quand), fin = new Date(debut.getTime() + 36e5), heure = (d: Date) => ({ dateTime: d.toISOString(), timeZone: 'Europe/Paris' }), corps = { summary: e.titre, status: 'confirmed', visibility: 'private', start: { date: null, ...heure(debut) }, end: { date: null, ...heure(fin) } }, base = `/calendars/${c(cal)}/events`;
  try { await appel(a, 'PATCH', `${base}/${idGoogle(e.id)}?sendUpdates=none`, corps); }
  catch (x) { if (!(x instanceof ErreurGoogle) || x.code !== 'ABSENT') throw x; await appel(a, 'POST', `${base}?sendUpdates=none`, { id: idGoogle(e.id), ...corps, start: heure(debut), end: heure(fin) }); }
}
export const effacer = (a: string, cal: string, id: string) => appel(a, 'DELETE', `/calendars/${c(cal)}/events/${idGoogle(id)}?sendUpdates=none`).catch((e) => { if (e.code !== 'ABSENT') throw e; });
export { idGoogle };
