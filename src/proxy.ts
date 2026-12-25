import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const PUBLIQUES = ['/connexion', '/invitation', '/api/messagerie', '/api/agenda/retour', '/depot', '/api/depot'];

export async function proxy(req: NextRequest) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL!, nonce = btoa(crypto.randomUUID()), dev = process.env.NODE_ENV === 'development';
  const csp = [`default-src 'self'`, `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`, `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob:`, `font-src 'self'`, `connect-src 'self' ${base} ${base.replace(/^http/, 'ws')}`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`].join('; ');
  const entetes = new Headers(req.headers);
  entetes.set('x-nonce', nonce);
  entetes.set('Content-Security-Policy', csp);
  let rep = NextResponse.next({ request: { headers: entetes } });

  const sb = createServerClient(base, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll(liste) {
        liste.forEach(({ name, value }) => req.cookies.set(name, value));
        entetes.set('cookie', req.cookies.toString());
        rep = NextResponse.next({ request: { headers: entetes } });
        liste.forEach(({ name, value, options }) => rep.cookies.set(name, value, options));
      },
    },
  });
  // Contrôle rapide pour l'affichage. Les vrais droits sont dans la base.
  const { data } = await sb.auth.getClaims();
  const chemin = req.nextUrl.pathname, publique = PUBLIQUES.some((p) => chemin.startsWith(p));
  let entre = publique || data?.claims.aal === 'aal2';
  // Version de test : la base peut accepter une session sans code du téléphone. C'est elle qui décide.
  if (!entre && data) entre = !!(await sb.from('profils').select('id').limit(1)).data?.length;
  if (!entre) {
    if (chemin.startsWith('/api/')) return NextResponse.json({ erreur: 'INTERDIT' }, { status: 401 });
    const cible = req.nextUrl.clone();
    cible.pathname = '/connexion'; cible.search = '';
    rep = NextResponse.redirect(cible);
  }
  rep.headers.set('Content-Security-Policy', csp);
  return rep;
}
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg).*)'] };
