import 'server-only';
import { createHmac } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { majuscule } from '../messages';
import { maitre } from '../serveur';
import { deplacer } from '../social/semaine';
import { accorder, type Commun, type Voulu } from './accorder';
import { ouvrir } from './coffre';
import { acces, creerCalendrier, ecrire, effacer, ErreurGoogle, idGoogle, lireDate, lireDates, revoquer, supprimerCalendrier } from './google';

const PASSE = 30 * 864e5, LOT = 60;
export interface Bilan { deplaces: { id: string; avant: string }[]; absents: string[]; change: boolean; reste: boolean }
/** Le titre n'est pas gardé : seulement une empreinte, pour voir s'il a changé. */
const empreinte = (t: string) => createHmac('sha256', process.env.AGENDA_CLE!).update(t).digest('base64url').slice(0, 16);
const sur = <T>(r: { data: T; error: unknown }): NonNullable<T> => { if (r.error || r.data == null) throw new Error('BASE'); return r.data; };
async function parQuatre<T>(l: T[], f: (x: T) => Promise<void>) { const file = [...l]; await Promise.all(Array.from({ length: 4 }, async () => { for (let x = file.shift(); x !== undefined; x = file.shift()) await f(x); })); }

/** Lu avec le compte de la personne : la base applique ses droits. Un formateur ne reçoit donc que les créneaux d'évaluation. */
async function voulus(client: SupabaseClient): Promise<{ liste: Voulu[]; versions: Map<string, number>; depuis: string }> {
  const depuis = new Date(Date.parse(sur(await client.rpc('maintenant')) as string) - PASSE).toISOString();
  const cr = sur(await client.from('creneaux').select('id, debut, sessions!inner(active)').eq('sessions.active', true).gte('debut', depuis)) as { id: string; debut: string }[], rdv: { id: string; quand: string; fait: boolean; version: number; suivi_dossiers: { prenom: string } }[] = [];
  for (let i = 0; ; i += 1000) { const l = sur(await client.from('suivi_evenements').select('id, quand, fait, version, suivi_dossiers!inner(prenom)').eq('type', 'rdv').gte('quand', depuis).order('id').range(i, i + 999)) as unknown as typeof rdv; rdv.push(...l); if (l.length < 1000) break; }
  return { depuis, versions: new Map(rdv.map((r) => [r.id, r.version])), liste: [
    ...cr.map((x) => ({ id: x.id, quand: x.debut, titre: 'Évaluations Triptik', fixe: true })),
    ...rdv.map((x) => ({ id: x.id, quand: x.quand, titre: `Rendez-vous ${majuscule(x.suivi_dossiers.prenom)}`.slice(0, 60), fixe: x.fait }))] };
}

export async function synchroniser(client: SupabaseClient, profil: string, remettre: string[] = []): Promise<Bilan> {
  const m = maitre(), { data: g, error } = await m.from('google_agendas').select('jeton, calendrier').eq('profil_id', profil).maybeSingle();
  if (error) throw new Error('BASE');
  if (!g?.jeton) throw new ErreurGoogle('A_RELIER');
  try {
    const v = await voulus(client), a = await acces(ouvrir(g.jeton, profil));
    let cal = g.calendrier as string, dates = new Map<string, Awaited<ReturnType<typeof lireDate>>>();
    const neuf = async () => {
      cal = await creerCalendrier(a); dates = new Map(); sur(await m.from('google_evenements').delete().eq('profil_id', profil).select('evenement'));
      // Deux synchronisations en même temps : une seule garde son agenda, l'autre efface le sien.
      const pris = sur(await m.from('google_agendas').update({ calendrier: cal }).eq('profil_id', profil).eq('calendrier', g.calendrier).select('profil_id'));
      if (!pris.length) { await supprimerCalendrier(a, cal); throw new ErreurGoogle('INDISPONIBLE'); }
    };
    if (!cal) await neuf(); else try { dates = await lireDates(a, cal, v.depuis); } catch (e) { if (e instanceof ErreurGoogle && e.code === 'ABSENT') await neuf(); else throw e; }

    const lignes = sur(await m.from('google_evenements').select('evenement, quand, empreinte').eq('profil_id', profil)) as { evenement: string; quand: string; empreinte: string }[];
    const commun = new Map<string, Commun>(lignes.map((l) => [l.evenement, l])), distants = new Map(v.liste.map((x) => [x.id, dates.get(idGoogle(x.id)) ?? null]));
    // Absent de la liste ne veut pas dire supprimé : il a pu être déplacé loin dans le passé. On vérifie un par un.
    await parQuatre(v.liste.filter((x) => commun.has(x.id) && !dates.has(idGoogle(x.id))), async (x) => { distants.set(x.id, await lireDate(a, cal, x.id)); });
    const d = accorder(v.liste, commun, distants, empreinte, deplacer, remettre), par = new Map(v.liste.map((x) => [x.id, x]));

    let change = false;
    for (const x of d.deplacer) {
      const { data, error: refus } = await client.from('suivi_evenements').update({ quand: x.quand }).eq('id', x.id).eq('version', v.versions.get(x.id)!).select('id');
      if (refus || !data.length) continue; // Modifié ici au même moment : Triptik gagne au prochain passage.
      change = true; const l = commun.get(x.id)!;
      sur(await m.from('google_evenements').update({ quand: x.quand, avant: l.quand }).eq('profil_id', profil).eq('evenement', x.id).select('evenement'));
    }
    const pousser = d.pousser.slice(0, LOT), retirer = d.retirer.slice(0, LOT);
    await parQuatre(pousser, async (id) => { const x = par.get(id)!; await ecrire(a, cal, x); sur(await m.from('google_evenements').upsert({ profil_id: profil, evenement: id, quand: x.quand, empreinte: empreinte(x.titre), avant: null }).select('evenement')); });
    await parQuatre(retirer, async (id) => { await effacer(a, cal, id); sur(await m.from('google_evenements').delete().eq('profil_id', profil).eq('evenement', id).select('evenement')); });
    sur(await m.from('google_agendas').update({ maj_le: new Date().toISOString() }).eq('profil_id', profil).select('profil_id'));
    const aVoir = sur(await m.from('google_evenements').select('evenement, avant').eq('profil_id', profil).not('avant', 'is', null)) as { evenement: string; avant: string }[];
    return { deplaces: aVoir.map((l) => ({ id: l.evenement, avant: l.avant })), absents: d.absents, change, reste: d.pousser.length > LOT || d.retirer.length > LOT };
  } catch (e) {
    if (e instanceof ErreurGoogle && e.code === 'A_RELIER') await m.from('google_agendas').update({ jeton: '' }).eq('profil_id', profil);
    throw e;
  }
}
/** Efface l'agenda « Triptik » chez Google, retire l'accès, oublie tout. Renvoie faux si l'agenda n'a pas pu être effacé. */
export async function delier(profil: string): Promise<boolean> {
  const m = maitre(), { data: g } = await m.from('google_agendas').select('jeton, calendrier').eq('profil_id', profil).maybeSingle();
  if (!g) return true;
  let efface = !g.calendrier;
  if (g.jeton) try { const durable = ouvrir(g.jeton, profil); try { if (g.calendrier) { await supprimerCalendrier(await acces(durable), g.calendrier); efface = true; } } finally { await revoquer(durable); } } catch { /* Accès déjà retiré, ou Google injoignable. */ }
  await m.from('google_agendas').delete().eq('profil_id', profil);
  return efface;
}
