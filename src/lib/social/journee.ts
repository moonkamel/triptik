// « Ma journée » : ce qui demande une action, du plus urgent au moins urgent. Fonction pure, sans score sur les personnes.
import { dateChiffres, heure, jourParis, plusJours } from '../dates';
import { ouverte, type Demarche, type Document, type Dossier, type Evenement } from './types';

export interface Tache { cle: string; dossier: Dossier; ton: 'rouge' | 'orange' | 'bleu'; titre: string; detail: string; jour: string; demarche?: Demarche; evenement?: Evenement }
export const SANS_NOUVELLES = 30, BIENTOT = 7, MANDAT = 30;
const RANG = { rouge: 0, orange: 1, bleu: 2 };
export const ecart = (de: string, a: string) => Math.round((Date.parse(a) - Date.parse(de)) / 864e5);
const dans = (n: number) => (n === 0 ? "aujourd'hui" : n === 1 ? 'demain' : `dans ${n} jours`), depuis = (n: number) => `${n} jour${n > 1 ? 's' : ''} de retard`;
/** La CNIL recommande deux ans au plus après le dernier contact. */
export function finConservation(d: Dossier): string { const [a, m, j] = d.dernier_contact.split('-'); return `${Number(a) + 2}-${m}-${m === '02' && j === '29' ? '28' : j}`; }

export function taches(dossiers: Dossier[], demarches: Demarche[], evenements: Evenement[], maintenant: Date, documents: Document[] = []): Tache[] {
  const auj = jourParis(maintenant), r: Tache[] = [], par = new Map(dossiers.map((d) => [d.id, d]));
  for (const d of dossiers) {
    if (finConservation(d) <= auj) { r.push({ cle: 'fin-' + d.id, dossier: d, ton: 'rouge', titre: 'Dossier à supprimer', detail: '2 ans sans contact', jour: finConservation(d) }); continue; }
    if (d.statut === 'clos') continue;
    const recus = documents.filter((k) => k.dossier_id === d.id && !k.valide);
    if (recus.length) r.push({ cle: 'papiers-' + d.id, dossier: d, ton: 'orange', titre: recus.length > 1 ? `${recus.length} papiers reçus` : 'Un papier reçu', detail: 'À ouvrir et à vérifier', jour: jourParis(recus.map((k) => k.recu_le).sort()[0]) });
    const n = ecart(d.dernier_contact, auj), prevu = evenements.some((e) => e.dossier_id === d.id && e.type === 'rdv' && !e.fait && jourParis(e.quand) >= auj);
    if (n >= SANS_NOUVELLES && !prevu) r.push({ cle: 'silence-' + d.id, dossier: d, ton: 'orange', titre: 'Prendre des nouvelles', detail: `Dernier contact il y a ${n} jours`, jour: plusJours(d.dernier_contact, SANS_NOUVELLES) });
    if (d.mandat_fin && ecart(auj, d.mandat_fin) <= MANDAT) { const m = ecart(auj, d.mandat_fin); r.push({ cle: 'mandat-' + d.id, dossier: d, ton: m < 0 ? 'rouge' : 'orange', titre: m < 0 ? 'Mandat Aidants Connect terminé' : 'Mandat Aidants Connect à renouveler', detail: `Fin le ${dateChiffres(d.mandat_fin)}`, jour: d.mandat_fin }); }
  }
  for (const x of demarches) {
    const d = par.get(x.dossier_id);
    if (!d || d.statut === 'clos' || finConservation(d) <= auj || !ouverte(x)) continue;
    const n = x.echeance ? ecart(auj, x.echeance) : null, base = { cle: x.id, dossier: d, demarche: x, jour: x.echeance ?? auj };
    if (n !== null && n < 0) r.push({ ...base, ton: 'rouge', titre: x.etat === 'deposee' ? `${x.titre} : réponse à relancer` : x.titre, detail: depuis(-n) });
    else if (n !== null && n <= BIENTOT) r.push({ ...base, ton: 'orange', titre: x.titre, detail: `Échéance ${dans(n)}` });
    else if (x.etat === 'bloquee') r.push({ ...base, ton: 'orange', titre: `${x.titre} : bloquée`, detail: x.note.split('\n')[0].slice(0, 90) || 'Raison à noter' });
  }
  for (const e of evenements) {
    const d = par.get(e.dossier_id);
    if (!d || d.statut === 'clos' || e.type !== 'rdv' || e.fait) continue;
    const j = jourParis(e.quand), base = { cle: e.id, dossier: d, evenement: e, jour: j };
    if (j < auj) r.push({ ...base, ton: 'orange', titre: 'Rendez-vous passé : a-t-il eu lieu ?', detail: `${dateChiffres(e.quand)}${e.texte ? ` · ${e.texte}` : ''}` });
    else if (j === auj) r.push({ ...base, ton: 'bleu', titre: `Rendez-vous à ${heure(e.quand)}`, detail: e.texte || "Aujourd'hui" });
  }
  return r.sort((a, b) => RANG[a.ton] - RANG[b.ton] || a.jour.localeCompare(b.jour) || a.cle.localeCompare(b.cle));
}
/** Rendez-vous et échéances des prochains jours, aujourd'hui exclu. */
export function aVenir(dossiers: Dossier[], demarches: Demarche[], evenements: Evenement[], maintenant: Date, jours = 14) {
  const auj = jourParis(maintenant), fin = plusJours(auj, jours), par = new Map(dossiers.filter((d) => d.statut === 'actif').map((d) => [d.id, d])), ok = (j: string) => j > auj && j <= fin;
  return [
    ...evenements.filter((e) => e.type === 'rdv' && !e.fait && par.has(e.dossier_id) && ok(jourParis(e.quand))).map((e) => ({ cle: e.id, dossier: par.get(e.dossier_id)!, jour: jourParis(e.quand), tri: e.quand, titre: `${heure(e.quand)} · Rendez-vous`, detail: e.texte })),
    ...demarches.filter((x) => ouverte(x) && x.echeance && par.has(x.dossier_id) && ok(x.echeance)).map((x) => ({ cle: x.id, dossier: par.get(x.dossier_id)!, jour: x.echeance!, tri: x.echeance!, titre: x.titre, detail: x.etat === 'deposee' ? 'Réponse attendue' : 'Échéance' })),
  ].sort((a, b) => a.jour.localeCompare(b.jour) || a.tri.localeCompare(b.tri));
}
