// Rapport pour les financeurs : des nombres, jamais de nom. Tout nombre de 1 à 4 est remplacé par « moins de 5 ».
import type { Bilan } from '../types';
import { demarche } from './catalogue';

export interface ChiffresSuivi {
  groupes: { nom: string; actifs: number; clos: number }[]; demarches: { en_cours: number; finies: number }; par_demarche: { code: string; dossiers: number | null }[];
  personnes: number; delai_reponse: number | null; rendez_vous: number;
}
export const masque = (n: number) => (n > 0 && n < 5 ? 'moins de 5' : String(n));
const s = (n: number) => (n > 1 ? 's' : '');
export function composerRapport(c: ChiffresSuivi, recrutement: { nom: string; bilan: Bilan } | null, date: string): string {
  const l = [`Triptik, bilan au ${date}`, ''];
  if (recrutement) { l.push(`Recrutement, ${recrutement.nom}`, ...recrutement.bilan.entonnoir.map((x) => `- ${x.nom} : ${masque(x.nombre)}`)); if (recrutement.bilan.delaiPremierContact !== null) l.push(`- Premier contact : ${String(recrutement.bilan.delaiPremierContact).replace('.', ',')} jour${recrutement.bilan.delaiPremierContact >= 2 ? 's' : ''} ouvré${recrutement.bilan.delaiPremierContact >= 2 ? 's' : ''} en moyenne`); l.push(''); }
  l.push('Accompagnement social', `- Personnes accompagnées : ${masque(c.personnes)}`, `- Rendez-vous tenus : ${masque(c.rendez_vous)}`, `- Démarches terminées : ${masque(c.demarches.finies)}`, `- Démarches en cours : ${masque(c.demarches.en_cours)}`);
  if (c.delai_reponse !== null) l.push(`- Délai moyen entre le dépôt et la réponse : ${c.delai_reponse} jour${s(c.delai_reponse)}`);
  if (c.par_demarche.length) l.push('', 'Personnes accompagnées par démarche', ...[...c.par_demarche].sort((a, b) => (b.dossiers ?? 0) - (a.dossiers ?? 0)).map((x) => `- ${demarche(x.code)?.titre ?? 'Autre démarche'} : ${x.dossiers ?? 'moins de 5'}`));
  return [...l, '', 'Les nombres inférieurs à 5 ne sont pas détaillés, pour que personne ne puisse être reconnu.'].join('\n');
}
