import { NextResponse } from 'next/server';
import { z } from 'zod';
import { maitre, memeOrigine, refus } from '@/lib/serveur';
import { depotActif, empreinte } from '@/lib/social/coffre';

const Demande = z.strictObject({ jeton: z.string().regex(/^[\w-]{43}$/) });
/** La liste des papiers demandés. Le jeton voyage dans le corps, jamais dans l'adresse. */
export async function POST(req: Request) {
  if (!(await memeOrigine())) return refus('INTERDIT', 403);
  const lu = Demande.safeParse(await req.json().catch(() => null));
  if (!lu.success || !depotActif()) return refus('LIEN_EXPIRE', 404);
  const { data, error } = await maitre().rpc('depot_lire', { p_empreinte: empreinte(lu.data.jeton) });
  if (error) return refus('PANNE', 500);
  return data ? NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } }) : refus('LIEN_EXPIRE', 404);
}
