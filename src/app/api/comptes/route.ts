import { NextResponse } from 'next/server';
import { z } from 'zod';
import { delier } from '@/lib/agenda/synchro';
import { exiger, maitre, refus } from '@/lib/serveur';

const Demande = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('liste') }),
  z.strictObject({ action: z.literal('inviter'), email: z.email().max(200), prenom: z.string().trim().min(1).max(60), role: z.enum(['admin', 'accompagnement', 'formateur']) }),
  z.strictObject({ action: z.literal('lien'), id: z.uuid() }),
  z.strictObject({ action: z.literal('double_auth'), id: z.uuid() }),
  z.strictObject({ action: z.literal('modifier'), id: z.uuid(), role: z.enum(['admin', 'accompagnement', 'formateur']), actif: z.boolean() }),
]);

export async function POST(req: Request) {
  const qui = await exiger(['admin']);
  if (!qui) return refus('INTERDIT', 403);
  const lu = Demande.safeParse(await req.json().catch(() => null));
  if (!lu.success) return refus('DONNEE_REFUSEE');
  const d = lu.data, m = maitre();
  const noter = (action: string, detail = '') => m.from('journal').insert({ par: qui.id, action, detail });
  // Le jeton reste après le « # » : il n'est jamais transmis au serveur ni écrit dans ses journaux.
  const lien = (jeton: string, type: string) => `/invitation#jeton=${jeton}&type=${type}`;

  if (d.action === 'liste') {
    const { data } = await m.auth.admin.listUsers({ perPage: 200 });
    return NextResponse.json({ comptes: data.users.map((u) => ({ id: u.id, email: u.email, vu: u.last_sign_in_at ?? null })) });
  }
  if (d.action === 'inviter') {
    const { data, error } = await m.auth.admin.generateLink({ type: 'invite', email: d.email });
    if (error || !data.user) return refus('COMPTE_EXISTANT');
    const p = await m.from('profils').insert({ id: data.user.id, prenom: d.prenom, role: d.role });
    if (p.error) return refus('ERREUR', 500);
    await noter('Compte créé', d.prenom);
    return NextResponse.json({ lien: lien(data.properties.hashed_token, 'invite') });
  }
  const { data: cible } = await m.from('profils').select('prenom').eq('id', d.id).maybeSingle();
  if (!cible) return refus('INTROUVABLE');
  if (d.action === 'lien') {
    const { data: u } = await m.auth.admin.getUserById(d.id);
    const { data, error } = await m.auth.admin.generateLink({ type: 'recovery', email: u.user!.email! });
    if (error) return refus('ERREUR', 500);
    await noter('Lien de mot de passe créé', cible.prenom);
    return NextResponse.json({ lien: lien(data.properties.hashed_token, 'recovery') });
  }
  if (d.action === 'double_auth') {
    const { data } = await m.auth.admin.mfa.listFactors({ userId: d.id });
    await Promise.all((data?.factors ?? []).map((f) => m.auth.admin.mfa.deleteFactor({ id: f.id, userId: d.id })));
    await noter('Double authentification réinitialisée', cible.prenom);
    return NextResponse.json({ ok: true });
  }
  if (d.id === qui.id) return refus('PROPRE_COMPTE');
  // Un compte coupé ou qui change de rôle ne garde pas de rendez-vous dans son agenda Google.
  const { data: avant } = await m.from('profils').select('role').eq('id', d.id).single();
  if (!d.actif || avant?.role !== d.role) await delier(d.id);
  await m.from('profils').update({ role: d.role, actif: d.actif }).eq('id', d.id);
  await m.auth.admin.updateUserById(d.id, { ban_duration: d.actif ? 'none' : '876000h' });
  await noter(d.actif ? 'Compte modifié' : 'Compte désactivé', cible.prenom);
  return NextResponse.json({ ok: true });
}
