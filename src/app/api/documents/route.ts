import { NextResponse } from 'next/server';
import { z } from 'zod';
import { exiger, refus } from '@/lib/serveur';
import { dechiffrer, depotActif } from '@/lib/social/coffre';

const Demande = z.union([z.strictObject({ id: z.uuid() }), z.strictObject({ actif: z.literal(true) })]);
/** Ouvre un papier reçu. La base vérifie les droits et laisse une trace ; le serveur déchiffre. */
export async function POST(req: Request) {
  const s = await exiger(['accompagnement']);
  if (!s) return refus('INTERDIT', 403);
  const lu = Demande.safeParse(await req.json().catch(() => null));
  if (!lu.success) return refus('DONNEE_REFUSEE');
  if ('actif' in lu.data) return NextResponse.json({ actif: depotActif() });
  const { id } = lu.data, { data, error } = await s.client.rpc('document_ouvrir', { p_id: id });
  if (error) return refus('PANNE', 500);
  if (!data) return refus('INTROUVABLE', 404);
  try { return new Response(new Uint8Array(dechiffrer(data.contenu, id, data.dossier)), { headers: { 'Content-Type': data.type, 'Cache-Control': 'no-store', 'Content-Disposition': 'attachment' } }); }
  catch { return refus('ILLISIBLE', 500); }
}
