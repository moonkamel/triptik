import { randomBytes } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { configure, ErreurGoogle, lienAccord } from '@/lib/agenda/google';
import { delier, synchroniser } from '@/lib/agenda/synchro';
import { adresseRetour, COOKIE } from '@/lib/agenda/retour';
import { exiger, maitre, refus } from '@/lib/serveur';

export const maxDuration = 60;
const Demande = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('etat') }), z.strictObject({ action: z.literal('relier') }), z.strictObject({ action: z.literal('delier') }),
  z.strictObject({ action: z.literal('synchroniser'), remettre: z.array(z.uuid()).max(50).optional() }), z.strictObject({ action: z.literal('vu'), id: z.uuid() }),
]);
export async function POST(req: Request) {
  const qui = await exiger(['admin', 'accompagnement', 'formateur']);
  if (!qui) return refus('INTERDIT', 403);
  const lu = Demande.safeParse(await req.json().catch(() => null));
  if (!lu.success) return refus('DONNEE_REFUSEE');
  const d = lu.data, m = maitre();
  if (d.action === 'etat') {
    if (!configure()) return NextResponse.json({ configure: false });
    const { data, error } = await m.from('google_agendas').select('jeton, maj_le').eq('profil_id', qui.id).maybeSingle();
    return error ? refus('ERREUR', 500) : NextResponse.json({ configure: true, relie: !!data?.jeton, aRelier: !!data && !data.jeton, maj: data?.maj_le ?? null });
  }
  if (!configure()) return refus('AGENDA_ABSENT');
  if (d.action === 'relier') {
    const etat = randomBytes(24).toString('base64url'), verif = randomBytes(48).toString('base64url'), retour = adresseRetour((await headers()).get('host')!);
    (await cookies()).set(COOKIE, [etat, verif, qui.id].join('.'), { httpOnly: true, secure: retour.startsWith('https'), sameSite: 'lax', path: '/api/agenda', maxAge: 600 });
    return NextResponse.json({ lien: lienAccord(retour, etat, verif) });
  }
  if (d.action === 'delier') { const efface = await delier(qui.id); await m.from('journal').insert({ par: qui.id, action: 'Google Agenda retiré' }); return NextResponse.json({ efface }); }
  if (d.action === 'vu') { const { error } = await m.from('google_evenements').update({ avant: null }).eq('profil_id', qui.id).eq('evenement', d.id); return error ? refus('ERREUR', 500) : NextResponse.json({ ok: true }); }
  try { return NextResponse.json(await synchroniser(qui.client, qui.id, d.remettre)); }
  catch (e) { return e instanceof ErreurGoogle && e.code === 'A_RELIER' ? refus('A_RELIER', 409) : refus('AGENDA_INDISPONIBLE', 502); }
}
