import { jourParis, ouvresEntre } from './dates';
import type { Bilan, Candidat, Contact, Evaluation, Prescripteur } from './types';

const CANAUX = [['appel', 'Téléphone'], ['sms', 'SMS'], ['mail', 'Mail'], ['whatsapp', 'WhatsApp']] as const;

export function calculerBilan(candidats: Candidat[], contacts: Contact[], evaluations: Evaluation[], prescripteurs: Prescripteur[]): Bilan {
  const ks = contacts.filter((k) => !k.annule_le).sort((a, b) => a.quand.localeCompare(b.quand));
  const par = new Map<string, Contact[]>();
  for (const k of ks) (par.get(k.candidat_id) ?? par.set(k.candidat_id, []).get(k.candidat_id)!).push(k);
  const ev = new Map(evaluations.map((e) => [e.candidat_id, e]));
  const contacte = (c: Candidat) => (par.get(c.id) ?? []).some((k) => k.cible === 'candidat' && k.sens === 'sortant');
  const present = (c: Candidat) => ev.get(c.id)?.presence === 'present';
  const convoque = (c: Candidat) => c.creneau_id !== null || !!ev.get(c.id)?.presence || (par.get(c.id) ?? []).some((k) => k.modele === 'convocation');
  const integre = (c: Candidat) => c.etape === 'integre';

  const delais = candidats.flatMap((c) => {
    const p = (par.get(c.id) ?? []).find((k) => k.cible === 'candidat' && k.sens === 'sortant');
    return p ? [ouvresEntre(jourParis(c.cree_le), jourParis(p.quand))] : [];
  });
  // Une réponse est attribuée au dernier canal utilisé avant elle.
  const canaux = CANAUX.map(([canal, nom]) => {
    let contactes = 0, repondu = 0;
    for (const l of par.values()) {
      const x = l.filter((k) => k.cible === 'candidat');
      if (!x.some((k) => k.canal === canal && k.sens === 'sortant')) continue;
      contactes++;
      const ok = canal === 'appel' ? x.some((k) => k.canal === 'appel' && k.sens === 'sortant' && k.resultat !== 'ne_repond_pas')
        : x.some((k, i) => k.sens === 'entrant' && k.resultat !== 'absent' && x.slice(0, i).findLast((y) => y.sens === 'sortant')?.canal === canal);
      if (ok) repondu++;
    }
    return { canal: nom, contactes, repondu, taux: contactes ? Math.round((repondu / contactes) * 100) : null };
  }).filter((x) => x.contactes > 0);

  const compte = new Map<string, number>();
  for (const c of candidats) if (c.motif_sortie) compte.set(c.motif_sortie, (compte.get(c.motif_sortie) ?? 0) + 1);
  const structure = new Map(prescripteurs.map((p) => [p.id, p.structure]));
  const st = new Map<string, Bilan['structures'][number]>();
  for (const c of candidats) {
    const n = (c.prescripteur_id && structure.get(c.prescripteur_id)) || 'Non précisée';
    const l = st.get(n) ?? { structure: n, inscrits: 0, presents: 0, integres: 0, sortis: 0 };
    l.inscrits++; if (present(c)) l.presents++; if (integre(c)) l.integres++; if (c.etape === 'sorti') l.sortis++;
    st.set(n, l);
  }
  const nb = (f: (c: Candidat) => boolean) => candidats.filter(f).length;
  return {
    entonnoir: [{ nom: 'Inscrits', nombre: candidats.length }, { nom: 'Contactés', nombre: nb(contacte) }, { nom: 'Convoqués', nombre: nb(convoque) },
      { nom: 'Présents', nombre: nb(present) }, { nom: 'Intégrés', nombre: nb(integre) }],
    delaiPremierContact: delais.length ? Math.round((delais.reduce((a, b) => a + b, 0) / delais.length) * 10) / 10 : null,
    canaux, motifs: [...compte].map(([nom, nombre]) => ({ nom, nombre })).sort((a, b) => b.nombre - a.nombre),
    structures: [...st.values()].sort((a, b) => b.inscrits - a.inscrits),
  };
}
