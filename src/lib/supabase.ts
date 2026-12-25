'use client';
import { createBrowserClient } from '@supabase/ssr';
export const sb = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
/** Version de test : vrai si la base accepte cette session sans code du téléphone. */
export const sansCode = async () => !!(await sb.from('profils').select('id').limit(1)).data?.length;
