// Un faux Google, sur cet ordinateur, qui suit les règles de l'API Agenda v3 utiles à l'outil. Aucune donnée ne sort.
import { createServer, type Server } from 'node:http';
import { createHash } from 'node:crypto';
export interface Evt { id: string; status: string; summary?: string; visibility?: string; start: { dateTime?: string; date?: string }; end: object; [k: string]: unknown }
export function googleSimule() {
  const g = { agendas: new Map<string, Map<string, Evt>>(), appels: [] as string[], corps: [] as string[], coupe: false, panne: false, sansDroit: false, revoques: 0, defi: '', refuse: false, n: 0 };
  const fusion = (a: any, b: any): any => { const r = { ...a }; for (const [k, v] of Object.entries(b)) if (v === null) delete r[k]; else r[k] = typeof v === 'object' && !Array.isArray(v) ? fusion(r[k] ?? {}, v) : v; return r; };
  const serveur: Server = createServer((q, r) => { let t = ''; q.on('data', (x) => (t += x)); q.on('end', () => {
    const u = new URL(q.url!, 'http://x'), rep = (c: number, j?: object) => { r.writeHead(c, { 'Content-Type': 'application/json' }); r.end(j ? JSON.stringify(j) : ''); };
    if (u.pathname === '/accord') { const p = u.searchParams; g.defi = p.get('code_challenge')!; const f = new URL(p.get('redirect_uri')!); f.searchParams.set('state', p.get('state')!); f.searchParams.set(g.refuse ? 'error' : 'code', g.refuse ? 'access_denied' : 'code-fictif'); g.appels.push(`accord ${p.get('scope')} ${p.get('access_type')}`); setTimeout(() => { r.writeHead(302, { Location: f.href }); r.end(); }, 200); return; /* Comme le vrai : jamais instantané, sinon la page change avant la fin du clic. */ }
    if (g.panne) return rep(503, {});
    const f = new URLSearchParams(t);
    if (u.pathname === '/revoquer') { g.revoques++; return rep(200, {}); }
    if (u.pathname === '/jeton') {
      if (g.coupe) return rep(400, { error: 'invalid_grant' });
      if (f.get('grant_type') === 'refresh_token') return f.get('refresh_token') === 'durable-fictif' ? rep(200, { access_token: 'court-fictif' }) : rep(400, { error: 'invalid_grant' });
      if (createHash('sha256').update(f.get('code_verifier') ?? '').digest('base64url') !== g.defi) return rep(400, { error: 'invalid_grant' });
      return rep(200, { access_token: 'court-fictif', refresh_token: 'durable-fictif', scope: g.sansDroit ? '' : 'https://www.googleapis.com/auth/calendar.app.created' });
    }
    if (q.headers.authorization !== 'Bearer court-fictif') return rep(401, {});
    g.appels.push(`${q.method} ${u.pathname}${u.search}`); if (t) g.corps.push(t);
    const [, , , , cal, , id] = u.pathname.split('/').map(decodeURIComponent), corps = t ? JSON.parse(t) : null;
    if (!cal) { const n = `agenda-${++g.n}@simule`; g.agendas.set(n, new Map()); return rep(200, { id: n, ...corps }); }
    const a = g.agendas.get(cal); if (!a) return rep(404, {});
    if (!u.pathname.includes('/events')) { if (q.method === 'DELETE') g.agendas.delete(cal); return rep(204); }
    if (!id && q.method === 'POST') { if (a.has(corps.id)) return rep(409, {}); if (!/^[0-9a-v]{5,1024}$/.test(corps.id)) return rep(400, {}); a.set(corps.id, fusion({}, corps)); return rep(200, a.get(corps.id)); }
    if (!id) return rep(200, { items: [...a.values()].filter((e) => e.status !== 'cancelled' && (e.start.dateTime ?? e.start.date!) >= u.searchParams.get('timeMin')!).map(({ id, status, start }) => ({ id, status, start })) });
    const e = a.get(id); if (!e) return rep(404, {});
    if (q.method === 'GET') return rep(200, { id, status: e.status, start: e.start });
    if (q.method === 'DELETE') { if (e.status === 'cancelled') return rep(410, {}); e.status = 'cancelled'; return rep(204); }
    a.set(id, fusion(e, corps)); return rep(200, a.get(id));
  }); });
  return { g, ouvrir: () => new Promise<void>((ok) => serveur.listen(4010, '127.0.0.1', ok)), fermer: () => new Promise<void>((ok) => { serveur.closeAllConnections(); serveur.close(() => ok()); }) };
}
