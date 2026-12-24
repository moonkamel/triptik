import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { CERFA, empreinteConnue, lienCerfa } from '@/lib/social/catalogue';
import { exiger, refus } from '@/lib/serveur';

const Demande = z.strictObject({ numero: z.string().refine((n) => Object.hasOwn(CERFA, n)), controle: z.boolean().optional() });
/** Va chercher le formulaire vierge sur le site officiel. Ne reçoit qu'un numéro de formulaire, jamais une donnée de personne. */
export async function POST(req: Request) {
  if (!(await exiger(['accompagnement']))) return refus('INTERDIT', 403);
  const lu = Demande.safeParse(await req.json().catch(() => null));
  if (!lu.success) return refus('DONNEE_REFUSEE');
  const { numero, controle } = lu.data;
  try {
    const r = await fetch(lienCerfa(numero), { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000), cache: 'no-store' });
    const b = Buffer.from(await r.arrayBuffer());
    if (!r.ok || b.length > 12e6 || b.subarray(0, 5).toString('latin1') !== '%PDF-') return refus('FORMULAIRE_ABSENT', 502);
    const aJour = createHash('sha256').update(b).digest('hex').slice(0, 16) === empreinteConnue(numero);
    if (controle) return NextResponse.json({ aJour });
    return new Response(new Uint8Array(b), { headers: { 'Content-Type': 'application/pdf', 'Cache-Control': 'no-store', 'X-A-Jour': aJour ? 'oui' : 'non' } });
  } catch { return refus('FORMULAIRE_ABSENT', 502); }
}
