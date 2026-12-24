// Toutes les dates métier sont des jours « AAAA-MM-JJ » à l'heure de Paris.
const fmtJour = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
const fmtHeure = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export const jourParis = (d: Date | string) => fmtJour.format(new Date(d));
export function minutesParis(d: Date | string): number {
  const p = fmtHeure.formatToParts(new Date(d));
  const v = (t: string) => Number(p.find((x) => x.type === t)!.value);
  return v('hour') * 60 + v('minute');
}
const enUtc = (jour: string) => new Date(jour + 'T12:00:00Z');
export function plusJours(jour: string, n: number): string {
  const d = enUtc(jour);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function paques(a: number): string {
  const g = a % 19, c = Math.floor(a / 100), h = (c - Math.floor(c / 4) - Math.floor((8 * c + 13) / 25) + 19 * g + 15) % 30;
  const i = h - Math.floor(h / 28) * (1 - Math.floor(29 / (h + 1)) * Math.floor((21 - g) / 11));
  const j = (a + Math.floor(a / 4) + i + 2 - c + Math.floor(c / 4)) % 7, l = i - j;
  const mois = 3 + Math.floor((l + 40) / 44), jour = l + 28 - 31 * Math.floor(mois / 4);
  return `${a}-${String(mois).padStart(2, '0')}-${String(jour).padStart(2, '0')}`;
}
const cacheFeries = new Map<number, Set<string>>();
export function estFerie(jour: string): boolean {
  const a = Number(jour.slice(0, 4));
  let s = cacheFeries.get(a);
  if (!s) {
    const p = paques(a);
    s = new Set([...['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25'].map((x) => `${a}-${x}`),
      plusJours(p, 1), plusJours(p, 39), plusJours(p, 50)]);
    cacheFeries.set(a, s);
  }
  return s.has(jour);
}
export function estOuvre(jour: string): boolean {
  const j = enUtc(jour).getUTCDay();
  return j !== 0 && j !== 6 && !estFerie(jour);
}
/** Ajoute n jours ouvrés (n négatif : recule). Avec n = 0, le jour même ou le prochain jour ouvré. */
export function plusOuvres(jour: string, n: number): string {
  const pas = n < 0 ? -1 : 1;
  let j = jour, reste = Math.abs(n);
  if (reste === 0) { while (!estOuvre(j)) j = plusJours(j, 1); return j; }
  while (reste > 0) { j = plusJours(j, pas); if (estOuvre(j)) reste--; }
  return j;
}
/** Nombre de jours ouvrés écoulés après « de », jusqu'à « a » compris. 0 si a <= de. */
export function ouvresEntre(de: string, a: string): number {
  let n = 0;
  for (let j = plusJours(de, 1); j <= a; j = plusJours(j, 1)) if (estOuvre(j)) n++;
  return n;
}

export const OUVERTURE = 9 * 60, FERMETURE = 19 * 60;
/** SMS possibles de 9h à 19h, les jours ouvrés. Renvoie la raison du blocage, ou null. */
export function blocageSms(maintenant: Date): string | null {
  const jour = jourParis(maintenant), m = minutesParis(maintenant);
  if (estFerie(jour)) return "Pas de SMS un jour férié";
  if (!estOuvre(jour)) return 'Pas de SMS le week-end';
  if (m < OUVERTURE) return 'Pas de SMS avant 9h';
  if (m >= FERMETURE) return 'Pas de SMS après 19h';
  return null;
}

const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o });
const fLong = f({ weekday: 'long', day: 'numeric', month: 'long' }), fCourt = f({ weekday: 'short', day: 'numeric', month: 'short' });
const premier = (s: string) => s.replace(/\b1 (janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)/, '1er $1');
const date = (x: string) => (x.length === 10 ? enUtc(x) : new Date(x));
export const dateLongue = (x: string) => premier(fLong.format(date(x)));
export const dateCourte = (x: string) => fCourt.format(date(x));
export const dateChiffres = (x: string) => f({ day: '2-digit', month: '2-digit', year: 'numeric' }).format(date(x));
export function heure(x: string | Date): string {
  const m = minutesParis(x);
  return `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`;
}
export function ilYa(x: string, maintenant: Date): string {
  const a = jourParis(x), b = jourParis(maintenant);
  const n = Math.round((enUtc(b).getTime() - enUtc(a).getTime()) / 864e5);
  return n <= 0 ? "aujourd'hui" : n === 1 ? 'hier' : `il y a ${n} jours`;
}
/** Instant correspondant à un jour et une heure de Paris. */
export function instantParis(jour: string, hhmm: string): string {
  const base = new Date(`${jour}T${hhmm}:00Z`);
  const [h, m] = hhmm.split(':').map(Number);
  let ecart = minutesParis(base) - (h * 60 + m);
  if (ecart < -720) ecart += 1440;
  return new Date(base.getTime() - ecart * 60000).toISOString();
}
