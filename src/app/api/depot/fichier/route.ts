import { NextResponse } from 'next/server';
import { z } from 'zod';
import { maitre, memeOrigine, refus } from '@/lib/serveur';
import { chiffrer, depotActif, empreinte, typeReel } from '@/lib/social/coffre';
import { TAILLE_MAX } from '@/lib/social/depot';

const Champs = z.strictObject({ jeton: z.string().regex(/^[\w-]{43}$/), id: z.uuid(), rang: z.coerce.number().int().min(0).max(19), fichier: z.instanceof(File) });
const CODES: Record<string, number> = { LIEN_EXPIRE: 404, TROP: 429, DONNEE_REFUSEE: 400 };
/** Reçoit un papier, le chiffre, puis l'ajoute au dossier. Le nom du fichier n'est pas gardé : il contient souvent un nom. */
export async function POST(req: Request) {
  if (!(await memeOrigine())) return refus('INTERDIT', 403);
  if (!depotActif()) return refus('LIEN_EXPIRE', 404);
  const n = Number(req.headers.get('content-length'));
  if (!n || n > TAILLE_MAX + 5000) return refus('TROP_LOURD', 413);
  const f = await req.formData().catch(() => null), lu = Champs.safeParse(f && Object.fromEntries(f));
  if (!lu.success) return refus('DONNEE_REFUSEE');
  const { jeton, id, rang, fichier } = lu.data, b = Buffer.from(await fichier.arrayBuffer()), type = typeReel(b);
  if (b.length > TAILLE_MAX) return refus('TROP_LOURD', 413);
  if (!type) return refus('TYPE_REFUSE', 415);
  const base = maitre(), e = empreinte(jeton), d = await base.rpc('depot_dossier', { p_empreinte: e });
  if (d.error) return refus('PANNE', 500);
  if (!d.data) return refus('LIEN_EXPIRE', 404);
  const r = await base.rpc('depot_ajouter', { p_empreinte: e, p_id: id, p_rang: rang, p_type: type, p_taille: b.length, p_contenu: chiffrer(b, id, d.data) });
  if (r.error) return refus('PANNE', 500);
  return r.data === 'OK' ? NextResponse.json({ ok: true }) : refus(r.data, CODES[r.data] ?? 400);
}
