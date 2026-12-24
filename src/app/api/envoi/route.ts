import { NextResponse } from 'next/server';
import { z } from 'zod';
import { blocageSms } from '@/lib/dates';
import { fournisseur } from '@/lib/messagerie';
import { exiger, maitre, refus } from '@/lib/serveur';

const Demande = z.strictObject({
  candidats: z.array(z.strictObject({ id: z.uuid(), version: z.int() })).min(1).max(50),
  cible: z.enum(['candidat', 'prescripteur']), prescripteur: z.uuid().nullable(), canal: z.enum(['sms', 'mail']),
  modele: z.string().max(60), objet: z.string().max(300), texte: z.string().min(1).max(5000), cle: z.uuid(),
});

export async function POST(req: Request) {
  const qui = await exiger(['admin', 'accompagnement']);
  if (!qui) return refus('INTERDIT', 403);
  const lu = Demande.safeParse(await req.json().catch(() => null));
  if (!lu.success) return refus('DONNEE_REFUSEE');
  const d = lu.data, f = fournisseur(), m = maitre();
  const [{ data: env }, { data: heure }, { data: session }] = await Promise.all([m.from('environnement').select('type').single(), m.rpc('maintenant'), m.from('sessions').select('mode_envoi').eq('active', true).single()]);
  if (session?.mode_envoi !== 'connecte') return refus('MODE_MANUEL');
  // Base réelle : jamais de faux envoi qui ferait croire que le message est parti.
  if (env?.type !== 'test' && f.factice) return refus('PAS_DE_PRESTATAIRE');
  // Base de test : jamais de vrai envoi.
  if (env?.type === 'test' && !f.factice) return refus('PAS_DE_PRESTATAIRE');
  if (/\{\w+\}/.test(d.texte)) return refus('VARIABLE_VIDE');
  if (d.canal === 'sms' && blocageSms(new Date(heure as string))) return refus('HORAIRE_SMS');

  // Le destinataire vient de la base, jamais du navigateur.
  const source = d.cible === 'candidat' ? m.from('candidats').select('telephone, email').eq('id', d.candidats[0].id) : m.from('prescripteurs').select('telephone, email').eq('id', d.prescripteur ?? '');
  const { data: dest } = await source.maybeSingle();
  const adresse = d.canal === 'sms' ? dest?.telephone : dest?.email;
  if (!adresse) return refus('PAS_DE_DESTINATAIRE');

  // Enregistré avant l'envoi : un double clic retrouve la clé et s'arrête là.
  const { data, error } = await qui.client.rpc('enregistrer_message', { p_candidats: d.candidats, p_cible: d.cible, p_prescripteur: d.prescripteur, p_canal: d.canal, p_modele: d.modele, p_texte: d.texte, p_cle: d.cle, p_connecte: true });
  if (error) return refus(/^[A-Z_]+$/.test(error.message) ? error.message : 'ERREUR');
  if (data.deja) return NextResponse.json({ deja: true, statut: null });
  const ids = data.fiches.map((x: { journal: number; contacts: { id: string; journal_id: number }[] }) => x.contacts.find((k) => k.journal_id === x.journal)!.id);
  let r: { id: string | null; statut: string };
  try { r = await f.envoyer({ canal: d.canal, destinataire: adresse, objet: d.objet, texte: d.texte, cle: d.cle }); } catch { r = { id: null, statut: 'echec' }; }
  await Promise.all(ids.map((id: string) => m.rpc('maj_envoi', { p_contact: id, p_id_externe: r.id, p_statut: r.statut })));
  return NextResponse.json({ deja: false, statut: r.statut });
}
