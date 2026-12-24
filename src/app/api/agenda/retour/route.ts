import { timingSafeEqual } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { fermer } from '@/lib/agenda/coffre';
import { configure, echanger, revoquer } from '@/lib/agenda/google';
import { adresseRetour, COOKIE } from '@/lib/agenda/retour';
import { maitre, session } from '@/lib/serveur';

const egal = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
/** Google ramène la personne ici. Le témoin posé au départ prouve que c'est bien elle qui a demandé le lien. */
export async function GET(req: Request) {
  const jar = await cookies(), temoin = jar.get(COOKIE)?.value.split('.') ?? [], q = new URL(req.url).searchParams, hote = (await headers()).get('host')!, qui = await session(['admin', 'accompagnement', 'formateur']);
  const page = qui?.role === 'accompagnement' ? '/suivi/semaine' : qui?.role === 'formateur' ? '/evaluations' : '/';
  // Le résultat reste après le « # », donc hors des journaux.
  const fin = (r: string) => new Response(null, { status: 303, headers: { Location: `${page}#agenda=${r}`, 'Cache-Control': 'no-store' } });
  jar.set(COOKIE, '', { path: '/api/agenda', maxAge: 0 });
  const [etat, verif, id] = temoin, code = q.get('code');
  if (!qui || !configure() || !etat || !verif || id !== qui.id || !egal(q.get('state') ?? '', etat)) return fin('erreur');
  if (!code) return fin('refuse');
  try {
    const durable = await echanger(code, adresseRetour(hote), verif);
    // L'agenda déjà créé est repris. Surtout ne pas retirer l'ancien accès : Google retirerait aussi le nouveau.
    const m = maitre(), { error } = await m.from('google_agendas').upsert({ profil_id: qui.id, jeton: fermer(durable, qui.id), relie_le: new Date().toISOString() });
    if (error) { await revoquer(durable); return fin('erreur'); }
    await m.from('journal').insert({ par: qui.id, action: 'Google Agenda relié' });
    return fin('relie');
  } catch { return fin('erreur'); }
}
