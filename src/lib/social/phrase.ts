// Une phrase tapée dans la barre (« rdv Awa jeudi 14h30 ») devient un rendez-vous ou un échange. Fonction pure : elle propose, la personne valide.
import { heure, instantParis, jourParis, minutesParis, plusJours } from '../dates';
import type { TypeEvenement } from './types';

export interface Nomme { id: string; prenom: string; nom: string }
export interface Phrase<T extends Nomme> { type: TypeEvenement; personnes: T[]; jour: string | null; heure: string | null; texte: string; quand: string | null; fait: boolean; manque: string[] }
/** Sans accent ni majuscule, à longueur égale : les positions restent valables dans le texte d'origine. */
const plat = (t: string) => [...t].map((c) => { const x = c.normalize('NFD')[0].toLowerCase(); return x.length === c.length ? x : c; }).join('');
export const simple = (t: string) => plat(t.normalize('NFC'));
const TYPES: [TypeEvenement, RegExp][] = [['rdv', /\b(rdv|rendez[- ]?vous)\b/], ['appel', /\b(appels?|appele[er]?|telephone[er]?)\b/], ['message', /\b(messages?|sms|mails?|whatsapp)\b/], ['entretien', /\bentretiens?\b/], ['note', /\bnotes?\b/]];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'], MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const VIDES = new Set(['de', 'du', 'la', 'le', 'el', 'al', 'un', 'et', 'en', 'da', 'des', 'les', 'a']);
const deux = (n: number) => String(n).padStart(2, '0');
const existe = (a: number, m: number, j: number) => { const x = `${a}-${deux(m)}-${deux(j)}`, d = new Date(x + 'T12:00:00Z'); return m >= 1 && m <= 12 && d.getUTCDate() === j && d.getUTCMonth() === m - 1 ? x : null; };

export function comprendre<T extends Nomme>(phrase: string, personnes: T[], maintenant: Date): Phrase<T> | null {
  const t = phrase.normalize('NFC'), auj = jourParis(maintenant), minutes = minutesParis(maintenant);
  let s = plat(t); const pris: [number, number][] = [];
  const prendre = (r: RegExp) => { const m = r.exec(s); if (!m) return null; pris.push([m.index, m.index + m[0].length]); s = s.slice(0, m.index) + ' '.repeat(m[0].length) + s.slice(m.index + m[0].length); return m; };
  const trouves = TYPES.map(([k, r]) => ({ k, r, i: s.search(r) })).filter((x) => x.i >= 0).sort((a, b) => a.i - b.i);
  if (!trouves.length) return null;
  const type = trouves[0].k, rdv = type === 'rdv'; prendre(trouves[0].r);

  let h: string | null = null; const mh = prendre(/\b([01]?\d|2[0-3]) ?(?:h|:) ?([0-5]\d)?\b/) ?? prendre(/\bmidi\b/);
  if (mh) h = mh[1] ? `${deux(Number(mh[1]))}:${mh[2] ?? '00'}` : '12:00';
  const enMinutes = h ? Number(h.slice(0, 2)) * 60 + Number(h.slice(3)) : null;

  let jour: string | null = null, faux = false;
  // Sans année : la prochaine date pour un rendez-vous, la dernière passée pour un échange.
  const poser = (j: number, m: number | null, a?: string) => {
    const an = Number(auj.slice(0, 4)), mo = Number(auj.slice(5, 7)), essais: (string | null)[] = [];
    if (a) essais.push(existe(a.length === 2 ? 2000 + Number(a) : Number(a), m!, j));
    else if (m) for (const x of [an - 1, an, an + 1]) essais.push(existe(x, m, j));
    else for (const x of [-1, 0, 1]) { const k = mo + x; essais.push(existe(k < 1 ? an - 1 : k > 12 ? an + 1 : an, k < 1 ? 12 : k > 12 ? 1 : k, j)); }
    const ok = essais.filter((x): x is string => !!x); jour = a ? ok[0] ?? null : (rdv ? ok.find((x) => x >= auj) : ok.findLast((x) => x <= auj)) ?? null; faux = !jour;
  };
  const chiffres = prendre(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/), lettres = chiffres ? null : prendre(new RegExp(`\\b(\\d{1,2})(?:er)? (${MOIS.join('|')})(?: (\\d{4}))?\\b`)), seul = chiffres || lettres ? null : prendre(/\ble (\d{1,2})(?:er)?\b(?! ?(?:h|:|\d))/);
  if (chiffres) poser(Number(chiffres[1]), Number(chiffres[2]), chiffres[3]); else if (lettres) poser(Number(lettres[1]), MOIS.indexOf(lettres[2]) + 1, lettres[3]); else if (seul) poser(Number(seul[1]), null);
  const nomme = prendre(new RegExp(`\\b(${JOURS.join('|')})(?: prochain| dernier)?\\b`));
  const relatif = prendre(/\b(apres[- ]demain|avant[- ]hier|aujourd['’ ]?hui|demain|hier)\b/);
  if (!jour && !faux) {
    if (relatif) jour = plusJours(auj, relatif[1].startsWith('apres') ? 2 : relatif[1].startsWith('avant') ? -2 : relatif[1] === 'demain' ? 1 : relatif[1] === 'hier' ? -1 : 0);
    else if (nomme) {
      const ici = new Date(auj + 'T12:00:00Z').getUTCDay(), vise = JOURS.indexOf(nomme[1]), n = (vise - ici + 7) % 7;
      jour = rdv ? plusJours(auj, n || (enMinutes !== null && enMinutes > minutes && !nomme[0].includes('prochain') ? 0 : 7)) : plusJours(auj, n ? n - 7 : nomme[0].includes('dernier') ? -7 : 0);
    } else if (!rdv) jour = auj;
  }

  // La ou les personnes dont le plus de mots du nom figurent dans la phrase.
  const mots = new Set(s.match(/[a-z0-9]+/g) ?? []), noms = (p: T) => (plat(`${p.prenom} ${p.nom}`.normalize('NFC')).match(/[a-z0-9]+/g) ?? []).filter((x) => x.length > 1 && !VIDES.has(x));
  const notes = personnes.map((p) => ({ p, n: new Set(noms(p).filter((x) => mots.has(x))) })), max = Math.max(0, ...notes.map((x) => x.n.size)), gagnants = max ? notes.filter((x) => x.n.size === max) : [];
  for (const x of new Set(gagnants.flatMap((g) => [...g.n]))) prendre(new RegExp(`(?<![a-z0-9])${x}(?![a-z0-9])`));

  let reste = ''; for (let i = 0; i < t.length; i++) reste += pris.some(([a, b]) => i >= a && i < b) ? '\u0000' : t[i];
  reste = reste.replace(/\u0000+/g, '\u0000'); let avant; do { avant = reste; reste = reste.replace(/(?<![\p{L}\d])(avec|le|la|à|a|au|chez|de|d['’])\s*\u0000/giu, '\u0000'); } while (reste !== avant);
  reste = reste.replace(/\u0000/g, ' ').replace(/\s+/g, ' ').replace(/ ,/g, ',').replace(/^[\s,;:.\-–]+|[\s,;:\-–]+$/g, ''); reste = reste.charAt(0).toUpperCase() + reste.slice(1);

  const manque: string[] = [], qui = gagnants.map((g) => g.p);
  if (!qui.length) manque.push('Qui ?'); else if (qui.length > 1) manque.push('Laquelle de ces personnes ?');
  if (!jour) manque.push(faux ? "Cette date n'existe pas" : 'Quel jour ?');
  else if (rdv && jour < auj) manque.push('Ce jour est passé'); else if (!rdv && jour > auj) manque.push('Ce jour est à venir'); else if (jour > plusJours(auj, 730) || jour < plusJours(auj, -3650)) manque.push('Vérifiez la date');
  if (rdv && !h) manque.push('Quelle heure ?');
  if (type === 'note' && !reste) manque.push('Que faut-il noter ?');
  const hm = h ?? (jour === auj ? `${deux(Math.floor(minutes / 60))}:${deux(minutes % 60)}` : '12:00'), quand = jour && (h || !rdv) ? instantParis(jour, hm) : null;
  if (!rdv && quand && quand > maintenant.toISOString() && jour === auj && h) manque.push('Cette heure est à venir');
  return { type, personnes: qui, jour, heure: h && quand ? heure(quand) : null, texte: reste.slice(0, 2000), quand, fait: !rdv || (!!quand && quand < maintenant.toISOString()), manque };
}
