// Compare les deux agendas et décide. Fonction pure : ni réseau, ni base.
export interface Voulu { id: string; quand: string; titre: string; /** Fixe : se change seulement dans Triptik. */ fixe: boolean }
export interface Commun { quand: string; empreinte: string }
/** Ce que Google contient. « null » : supprimé là-bas. « jour » : posé sur la journée entière, sans heure. */
export type Distant = { quand: string } | { jour: string } | null;
export interface Decision { pousser: string[]; retirer: string[]; deplacer: { id: string; quand: string }[]; absents: string[] }

const memes = (a: string, b: string) => Date.parse(a) === Date.parse(b);
/**
 * Trois règles : un changement d'un seul côté passe de l'autre ; si les deux ont changé, Triptik gagne ;
 * un rendez-vous supprimé dans Google n'est jamais supprimé ici sans l'accord de la personne.
 */
export function accorder(voulus: Voulu[], commun: Map<string, Commun>, distants: Map<string, Distant>, empreinte: (titre: string) => string, garderHeure: (quand: string, jour: string) => string, remettre: string[] = []): Decision {
  const r: Decision = { pousser: [], retirer: [], deplacer: [], absents: [] }, vus = new Set<string>();
  for (const v of voulus) {
    vus.add(v.id); const c = commun.get(v.id), d = distants.get(v.id) ?? null;
    if (!c || remettre.includes(v.id)) { r.pousser.push(v.id); continue; }
    const iciChange = !memes(v.quand, c.quand);
    if (!d) { if (v.fixe || iciChange) r.pousser.push(v.id); else r.absents.push(v.id); continue; }
    const la = 'jour' in d ? garderHeure(v.quand, d.jour) : d.quand;
    if (!memes(la, c.quand) && !iciChange && !v.fixe) { r.deplacer.push({ id: v.id, quand: new Date(la).toISOString() }); continue; }
    if (iciChange || !memes(la, v.quand) || 'jour' in d || c.empreinte !== empreinte(v.titre)) r.pousser.push(v.id);
  }
  for (const id of commun.keys()) if (!vus.has(id)) r.retirer.push(id);
  return r;
}
