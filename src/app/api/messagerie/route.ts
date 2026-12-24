import { NextResponse } from 'next/server';
import { comprendre, fournisseur } from '@/lib/messagerie';
import { maitre, refus } from '@/lib/serveur';

/** Retours du prestataire : accusés de réception et réponses. Signature obligatoire. */
export async function POST(req: Request) {
  const corps = await req.text();
  const e = corps.length > 20000 ? null : await fournisseur().lire(corps, req.headers);
  if (!e || !e.id) return refus('INTERDIT', 401);
  const m = maitre();
  const { error } = e.type === 'statut'
    ? await m.rpc('maj_envoi', { p_contact: null, p_id_externe: e.id, p_statut: e.statut })
    : await m.rpc('reponse_recue', { p_id_externe: e.id, p_contenu: comprendre(e.texte), p_note: e.texte });
  return error ? refus('ERREUR', 500) : NextResponse.json({ ok: true });
}
