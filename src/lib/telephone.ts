/** Ramène un numéro à la forme +33612345678. Vide si absent, null si illisible. */
export function normaliserTelephone(brut: string): string | null {
  const s = brut.trim();
  if (s === '' || /^[-–—.\s]+$/.test(s)) return '';
  let n = s.replace(/\(0\)/g, '').replace(/[\s.\-–/()\u00a0\u202f]/g, '');
  const plus = n.startsWith('+') || n.startsWith('00');
  n = n.replace(/^\+|^00/, '');
  if (!/^\d+$/.test(n)) return null;
  if (n.startsWith('33') && (n.length === 11 || (n.length === 12 && n[2] === '0'))) {
    const fin = n.slice(n.length - 9);
    return fin[0] === '0' ? null : '+33' + fin;
  }
  if (plus) return n.startsWith('33') || n.length < 8 || n.length > 15 ? null : '+' + n;
  if (n.length === 10 && n[0] === '0' && n[1] !== '0') return '+33' + n.slice(1);
  if (n.length === 9 && n[0] !== '0') return '+33' + n;
  return null;
}
/** Un fixe français (01 à 05, 08, 09) ne reçoit jamais de SMS. */
export const estMobile = (t: string) => t !== '' && !/^\+33[^67]/.test(t);
export function afficherTelephone(t: string): string {
  if (!t.startsWith('+33')) return t;
  return ('0' + t.slice(3)).replace(/(\d\d)(?=\d)/g, '$1 ');
}
