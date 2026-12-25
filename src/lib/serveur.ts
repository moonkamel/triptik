import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import type { Role } from './types';

/** Client avec la clé secrète. Ne jamais importer côté navigateur (« server-only » l'empêche). */
export const maitre = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
export const refus = (erreur: string, status = 400) => NextResponse.json({ erreur }, { status });

/** Vérifie l'origine, la session et le rôle. La base ne rend le profil qu'après double authentification. */
export const exiger = async (roles: Role[]) => ((await memeOrigine()) ? session(roles) : null);
/** La demande vient bien d'une page de cet outil. */
export async function memeOrigine() {
  const h = await headers(), origine = h.get('origin');
  return !!origine && URL.canParse(origine) && new URL(origine).host === h.get('host');
}
/** Sans contrôle d'origine : seulement pour un retour de Google, protégé par son propre témoin. */
export async function session(roles: Role[]) {
  const jar = await cookies();
  const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: { getAll: () => jar.getAll(), setAll: (l) => l.forEach(({ name, value, options }) => jar.set(name, value, options)) },
  });
  const { data: { user } } = await client.auth.getUser();
  if (!user) return null;
  const { data: p } = await client.from('profils').select('id, role').eq('id', user.id).maybeSingle();
  return p && roles.includes(p.role) ? { client, id: p.id as string, role: p.role as Role } : null;
}
