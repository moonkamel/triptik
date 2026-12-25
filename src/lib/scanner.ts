// Scanner de papiers, sans service extérieur : tout se calcule dans le téléphone.
// 1. trouver la feuille ; 2. suivre ses bords, même courbes ; 3. l'aplatir ; 4. redresser les lignes ; 5. effacer les ombres.
// Il ne fait que déplacer et éclaircir des points de la photo : aucun texte n'est deviné ni réécrit.
export interface Image4 { l: number; h: number; p: Uint8ClampedArray }
export type Point = [number, number];
/** Coins dans l'ordre haut gauche, haut droit, bas droit, bas gauche. Bords : écart entre le vrai bord et la ligne droite, en part de feuille. */
export interface Cadre { coins: Point[]; bords: Float32Array[]; trouve: boolean }

const N = 64, borner = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
type Mat = number[];
/** Perspective qui envoie le carré (0,0)-(1,1) sur les quatre coins. */
export function perspective(c: Point[]): Mat {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = c as [Point, Point, Point, Point], sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, z = dx1 * dy2 - dx2 * dy1 || 1e-9, g = (sx * dy2 - dx2 * sy) / z, h = (dx1 * sy - sx * dy1) / z;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}
const aller = (m: Mat, u: number, v: number): Point => { const w = m[6]! * u + m[7]! * v + 1; return [(m[0]! * u + m[1]! * v + m[2]!) / w, (m[3]! * u + m[4]! * v + m[5]!) / w]; };
function inverse(m: Mat): Mat { const [a, b, c, d, e, f, g, h, i] = m as [number, number, number, number, number, number, number, number, number], A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, z = a * A + b * B + c * C || 1e-12; const r = [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((x) => x / z), k = r[8] || 1e-12; return r.map((x) => x / k); }

/** Réduction par moyenne : une valeur par point et par couleur. */
function reduire(im: Image4, max: number): { l: number; h: number; k: number; c: Float32Array[] } {
  const k = Math.max(1, Math.max(im.l, im.h) / max), l = Math.max(8, Math.floor(im.l / k)), h = Math.max(8, Math.floor(im.h / k)), c = [0, 1, 2].map(() => new Float32Array(l * h));
  for (let y = 0; y < h; y++) { const y0 = Math.floor(y * k), y1 = Math.max(y0 + 1, Math.min(im.h, Math.floor((y + 1) * k))); for (let x = 0; x < l; x++) {
    const x0 = Math.floor(x * k), x1 = Math.max(x0 + 1, Math.min(im.l, Math.floor((x + 1) * k))); let r = 0, g = 0, b = 0, n = 0;
    for (let j = y0; j < y1; j++) for (let i = x0, q = (j * im.l + x0) * 4; i < x1; i++, q += 4) { r += im.p[q]!; g += im.p[q + 1]!; b += im.p[q + 2]!; n++; }
    const o = y * l + x; c[0]![o] = r / n; c[1]![o] = g / n; c[2]![o] = b / n;
  } }
  return { l, h, k, c };
}
/** Moyenne glissante, deux passes : proche d'un flou doux, et rapide. */
function flou(a: Float32Array, l: number, h: number, r: number, passes = 2): Float32Array {
  let s = a; if (r < 1) return a;
  for (let n = 0; n < passes; n++) for (const sens of [0, 1]) {
    const d = new Float32Array(a.length), [L, H, px, py] = sens ? [h, l, l, 1] : [l, h, 1, l];
    for (let y = 0; y < H; y++) { let t = 0; const o = y * py; for (let i = -r; i <= r; i++) t += s[o + borner(i, 0, L - 1) * px]!; for (let x = 0; x < L; x++) { d[o + x * px] = t / (2 * r + 1); t += s[o + Math.min(L - 1, x + r + 1) * px]! - s[o + Math.max(0, x - r) * px]!; } }
    s = d;
  }
  return s;
}
const extreme = (a: Float32Array, l: number, h: number, r: number, plus: boolean): Float32Array => { let s = a; for (const sens of [0, 1]) { const d = new Float32Array(a.length); for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) { let m = plus ? -1e9 : 1e9; for (let i = -r; i <= r; i++) { const q = sens ? borner(y + i, 0, h - 1) * l + x : y * l + borner(x + i, 0, l - 1), v = s[q]!; if (plus ? v > m : v < m) m = v; } d[y * l + x] = m; } s = d; } return s; };
/** Force du changement de couleur en chaque point. */
function contours(c: Float32Array[], l: number, h: number): Float32Array {
  const g = new Float32Array(l * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < l - 1; x++) { const o = y * l + x; let s = 0; for (const a of c) { const gx = a[o + 1]! - a[o - 1]! + 0.5 * (a[o + 1 - l]! - a[o - 1 - l]! + a[o + 1 + l]! - a[o - 1 + l]!), gy = a[o + l]! - a[o - l]! + 0.5 * (a[o + l - 1]! - a[o - l - 1]! + a[o + l + 1]! - a[o - l + 1]!); s += gx * gx + gy * gy; } g[o] = Math.sqrt(s / 3) / 2; }
  return g;
}
const rang = (a: Float32Array, q: number) => { const b = Float32Array.from(a).sort(); return b[Math.min(b.length - 1, Math.floor(q * b.length))]!; };

/** La plus grande tache d'un masque, trous bouchés. */
function tache(m: Uint8Array, l: number, h: number): { m: Uint8Array; aire: number } | null {
  const vu = new Int32Array(l * h), pile = new Int32Array(l * h); let mieux = 0, qui = 0, n = 0;
  for (let i = 0; i < m.length; i++) if (m[i] && !vu[i]) { n++; let t = 0, a = 0, cx = 0; pile[t++] = i; vu[i] = n; while (t) { const q = pile[--t]!, x = q % l; a++; if (Math.abs(x / l - 0.5) < 0.25 && Math.abs(q / l / h - 0.5) < 0.25) cx++; if (x > 0 && m[q - 1] && !vu[q - 1]) { vu[q - 1] = n; pile[t++] = q - 1; } if (x < l - 1 && m[q + 1] && !vu[q + 1]) { vu[q + 1] = n; pile[t++] = q + 1; } if (q >= l && m[q - l] && !vu[q - l]) { vu[q - l] = n; pile[t++] = q - l; } if (q < l * (h - 1) && m[q + l] && !vu[q + l]) { vu[q + l] = n; pile[t++] = q + l; } } if (a + cx * 2 > mieux) { mieux = a + cx * 2; qui = n; } }
  if (!qui) return null;
  const dehors = new Uint8Array(l * h); let t = 0; const poser = (q: number) => { if (!dehors[q] && vu[q] !== qui) { dehors[q] = 1; pile[t++] = q; } };
  for (let x = 0; x < l; x++) { poser(x); poser((h - 1) * l + x); } for (let y = 0; y < h; y++) { poser(y * l); poser(y * l + l - 1); }
  while (t) { const q = pile[--t]!, x = q % l; if (x > 0) poser(q - 1); if (x < l - 1) poser(q + 1); if (q >= l) poser(q - l); if (q < l * (h - 1)) poser(q + l); }
  let aire = 0; const r = dehors.map((x) => { aire += 1 - x; return 1 - x; }); return { m: r, aire };
}
function dilater(m: Uint8Array, l: number, h: number, r: number, v: 0 | 1): Uint8Array { let s = m; for (let n = 0; n < r; n++) { const d = s.slice(); for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) { const o = y * l + x; if (s[o] !== v) { if ((x > 0 && s[o - 1] === v) || (x < l - 1 && s[o + 1] === v) || (y > 0 && s[o - l] === v) || (y < h - 1 && s[o + l] === v)) d[o] = v; } } s = d; } return s; }
const aireDe = (c: Point[]) => Math.abs(c.reduce((s, [x, y], i) => { const [a, b] = c[(i + 1) % c.length]!; return s + x * b - a * y; }, 0)) / 2;
/** Les quatre coins d'une tache : les points les plus « en coin » une fois la perspective retirée. */
function coinsDe(pts: Point[]): Point[] | null {
  let c: Point[] = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => pts.reduce((m, p) => (p[0] * a! + p[1] * b! < m[0] * a! + m[1] * b! ? p : m)));
  // Départ pour une feuille très tournée : les points les plus à gauche, en haut, à droite, en bas.
  const d: Point[] = [[0, 1], [-1, 0], [0, -1], [1, 0]].map(([a, b]) => pts.reduce((m, p) => (p[0] * a! + p[1] * b! < m[0] * a! + m[1] * b! ? p : m))); if (aireDe(d) > aireDe(c) * 1.05) c = d;
  for (let n = 0; n < 4; n++) { if (aireDe(c) < 50) return null; const m = inverse(perspective(c)), q = pts.map((p) => aller(m, p[0], p[1])); c = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => { let k = 0, v = 1e9; q.forEach(([x, y], i) => { const s = x * a! + y * b!; if (Math.abs(x) < 3 && Math.abs(y) < 3 && s < v) { v = s; k = i; } }); return pts[k]!; }); }
  for (let i = 0; i < 4; i++) { const [a, b, e] = [c[(i + 3) % 4]!, c[i]!, c[(i + 1) % 4]!], u = [a[0] - b[0], a[1] - b[1]], v = [e[0] - b[0], e[1] - b[1]], z = Math.hypot(u[0]!, u[1]!) * Math.hypot(v[0]!, v[1]!), cr = (v[0]! * u[1]! - v[1]! * u[0]!) / (z || 1); if (cr < 0.6) return null; }
  return c;
}
/** Largeur divisée par hauteur du vrai papier, d'après la perspective et l'objectif courant d'un téléphone. */
export function proportion(c: Point[], l: number, h: number): number {
  const m = perspective(c.map(([x, y]) => [x - l / 2, y - h / 2])), f = 0.77 * Math.max(l, h), n = (a: number, b: number, z: number) => Math.hypot(a / f, b / f, z);
  let r = n(m[0]!, m[3]!, m[6]!) / (n(m[1]!, m[4]!, m[7]!) || 1);
  for (const x of [1 / Math.SQRT2, Math.SQRT2, 85.6 / 54, 54 / 85.6]) if (Math.abs(r / x - 1) < 0.09) { r = x; break; }
  return borner(r, 0.2, 5);
}

/** Cherche la feuille par plusieurs méthodes, puis garde la réponse dont les bords sont les plus nets. */
export function trouver(im: Image4, finesse = 330): Cadre {
  const { l, h, k, c } = reduire(im, finesse), doux = c.map((a) => flou(a, l, h, 1, 1)), lum = new Float32Array(l * h).map((_, i) => 0.3 * doux[0]![i]! + 0.59 * doux[1]![i]! + 0.11 * doux[2]![i]!), teinte = lum.map((v, i) => Math.max(doux[0]![i]!, doux[1]![i]!, doux[2]![i]!) - Math.min(doux[0]![i]!, doux[1]![i]!, doux[2]![i]!) + 0 * v);
  const masques: Uint8Array[] = [], seuil = (a: Float32Array, s: number, plus: boolean) => { const m = new Uint8Array(l * h); for (let i = 0; i < m.length; i++) m[i] = plus === a[i]! > s ? 1 : 0; return m; };
  for (const q of [0.35, 0.55, 0.75]) masques.push(seuil(lum, rang(lum, q), true));
  for (const q of [0.45]) masques.push(seuil(teinte, rang(teinte, q), false));
  // Contours francs : le bord d'une feuille est net, celui d'une ombre est doux. En logarithme, un bord à l'ombre compte autant.
  const log = c.map((a) => a.map((v) => Math.log(20 + v))), vif = contours(log.map((a) => flou(a, l, h, 1, 1)), l, h), mou = contours(log.map((a) => flou(a, l, h, 5)), l, h), franc = vif.map((v, i) => Math.max(0, v - 1.6 * mou[i]!));
  for (const s of [0.01, 0.015, 0.022, 0.032, 0.045, 0.065, 0.09]) { const m = seuil(franc, s, false); masques.push(m, dilater(m, l, h, 1, 0)); }
  // Couleur du centre : une feuille a une teinte régulière, même à l'ombre.
  const med = [0, 1, 2].map((n) => { const v: number[] = []; for (let y = Math.floor(h * 0.35); y < h * 0.65; y += 2) for (let x = Math.floor(l * 0.35); x < l * 0.65; x += 2) v.push(Math.log(8 + doux[n]![y * l + x]!)); return v.sort((a, b) => a - b)[Math.floor(v.length * 0.7)]!; }), ecart = lum.map((_, i) => { const a = [0, 1, 2].map((n) => Math.log(8 + doux[n]![i]!) - med[n]!), m = (a[0]! + a[1]! + a[2]!) / 3; return Math.hypot(a[0]! - m, a[1]! - m, a[2]! - m) * 3 + Math.max(0, -m - 0.25) * 0.6; });
  for (const s of [0.12, 0.2, 0.32]) masques.push(seuil(ecart, s, false));
  let mieux = 0, coins: Point[] | null = null, ecarts: Float32Array[] = [];
  for (const m0 of masques) for (const r of [1, 4]) {
    // Fermer efface le texte, ouvrir coupe les liens fins avec le fond.
    const t1 = tache(dilater(dilater(m0, l, h, 1, 0), l, h, 1, 1), l, h); if (!t1 || t1.aire < l * h * 0.06) continue;
    const t = tache(dilater(dilater(t1.m, l, h, r, 0), l, h, r, 1), l, h); if (!t || t.aire < l * h * 0.06) continue;
    const pts: Point[] = [], nets: number[] = []; let bord = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) { const o = y * l + x; if (!t.m[o]) continue; const lim = x < 2 || y < 2 || x > l - 3 || y > h - 3; if (!lim && t.m[o - 1] && t.m[o + 1] && t.m[o - l] && t.m[o + l]) continue; if (lim && x > 0 && y > 0 && x < l - 1 && y < h - 1 && t.m[o - 1] && t.m[o + 1] && t.m[o - l] && t.m[o + l]) continue; pts.push([x, y]); let v = 0; if (lim) bord++; else for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) v = Math.max(v, franc[borner(y + j, 0, h - 1) * l + borner(x + i, 0, l - 1)]!); nets.push(Math.min(1, v / 0.045)); }
    if (pts.length < 40) continue; const q = coinsDe(pts); if (!q) continue;
    // Le bord le moins net compte autant que la moyenne : une ombre ne trompe que d'un côté.
    const iv = inverse(perspective(q)), cote = [0, 0, 0, 0], nb = [0, 0, 0, 0], B = 28, som = new Float32Array(4 * B), nbr = new Float32Array(4 * B); pts.forEach((p, i) => { const [u, v] = aller(iv, p[0], p[1]), e = [Math.abs(v), Math.abs(1 - u), Math.abs(1 - v), Math.abs(u)], k = e.indexOf(Math.min(...e)); cote[k]! += nets[i]!; nb[k]!++; const z = k * B + borner(Math.floor((k % 2 ? v : u) * B), 0, B - 1); som[z]! += [v, u - 1, v - 1, u][k]!; nbr[z]!++; });
    // Un vrai bord est droit ou courbe, jamais en dents de scie.
    let dents = 0; for (let k = 0; k < 4; k++) for (let i = 1; i < B - 1; i++) { const z = k * B + i, m = (n: number) => som[z + n]! / (nbr[z + n]! || 1); dents += Math.abs(m(-1) - 2 * m(0) + m(1)); } dents /= 4 * B;
    const net = 0.5 * nets.reduce((s, x) => s + x, 0) / nets.length + 0.5 * Math.min(...cote.map((x, i) => x / (nb[i] || 1)));
    const a = aireDe(q), plein = Math.min(a, t.aire) / Math.max(a, t.aire), p = proportion(q, l, h), note = plein ** 3 * net ** 2 * Math.exp(-dents * 90) * Math.sqrt(a / (l * h)) * (1 - 0.8 * (bord / pts.length)) * (p < 0.3 || p > 3.4 ? 0.4 : 1);
    if (note > mieux) { mieux = note; coins = q.map(([x, y]) => [(x + 0.5) * k, (y + 0.5) * k]);
      // La forme des bords, telle que vue : départ pour le suivi fin.
      ecarts = [0, 1, 2, 3].map((b) => { const m: number[] = []; for (let i = 0; i < B; i++) m.push(nbr[b * B + i] ? som[b * B + i]! / nbr[b * B + i]! : NaN); for (let i = 0; i < B; i++) if (Number.isNaN(m[i]!)) m[i] = m[i - 1] ?? 0; const e = new Float32Array(N + 1); for (let n = 1; n < N; n++) { const t = (n / N) * B - 0.5, i = Math.floor(t), v = (z: number) => (z < 0 || z >= B ? 0 : m[z]!); e[n] = v(i) + (v(i + 1) - v(i)) * (t - i); } return e; }); }
  }
  if (!coins || mieux < 0.2) return finesse < 420 ? trouver(im, 420) : { ...entiere(im), trouve: false };
  // Le haut du papier est le bord le plus haut dans la photo.
  const haut = [0, 1, 2, 3].reduce((m, i) => { const y = coins![i]![1] + coins![(i + 1) % 4]![1], x = coins![i]![0] < coins![(i + 1) % 4]![0]; return x && y < m[1]! ? [i, y] : m; }, [0, 1e9])[0]!; coins = [0, 1, 2, 3].map((i) => coins![(i + haut) % 4]!); ecarts = tourner(ecarts, haut);
  return { ...suivre(im, coins, 0.02, ecarts), trouve: true };
}
export const entiere = (im: Image4): Cadre => ({ coins: [[0, 0], [im.l, 0], [im.l, im.h], [0, im.h]], bords: [0, 1, 2, 3].map(() => new Float32Array(N + 1)), trouve: false });

/** Bords décrits depuis un autre coin de départ : un bord parcouru à l'envers change de sens. */
function tourner(e: Float32Array[], n: number): Float32Array[] {
  let r = e; const env = (a: Float32Array) => Float32Array.from(a).reverse(), neg = (a: Float32Array) => a.map((x) => -x);
  // Nouveau repère après un quart de tour : u' = v, v' = 1 - u.
  for (let i = 0; i < n; i++) { const [H, D, B, G] = r as [Float32Array, Float32Array, Float32Array, Float32Array]; r = [neg(D), env(B), neg(G), env(H)]; }
  return r;
}
/** Suit chaque bord entre deux coins, même s'il est courbe : le chemin le plus net et le plus lisse. */
export function suivre(im: Image4, depart: Point[], large = 0.06, forme?: Float32Array[]): Cadre {
  const r = reduire(im, 1100), lisse = r.c.map((a) => flou(a, r.l, r.h, 1, 1)), g = contours(lisse, r.l, r.h), plat = [0, 1, 2, 3].map(() => new Float32Array(N + 1));
  let coins: Point[] = depart.map(([x, y]) => [x / r.k, y / r.k]), bords = forme ?? plat;
  const lire = (x: number, y: number) => { if (x < 1 || y < 1 || x >= r.l - 2 || y >= r.h - 2) return 0; const a = Math.floor(x), b = Math.floor(y), fx = x - a, fy = y - b, o = b * r.l + a; return (g[o]! * (1 - fx) + g[o + 1]! * fx) * (1 - fy) + (g[o + r.l]! * (1 - fx) + g[o + r.l + 1]! * fx) * fy; };
  const M = 60;
  for (const [tour, marge] of [large, 0.02, 0.01].entries()) {
    const m = perspective(coins), lignes: Point[][] = [], neufs: Float32Array[] = [];
    for (let b = 0; b < 4; b++) {
      const cout = new Float32Array((N + 1) * (2 * M + 1)), prec = new Int16Array(cout.length), pt = (i: number, e: number): Point => { const t = i / N, d = tour || forme ? bords[b]![i]! : 0, z = e + d; return b === 0 ? aller(m, t, z) : b === 2 ? aller(m, t, 1 + z) : b === 3 ? aller(m, z, t) : aller(m, 1 + z, t); };
      let fortMax = 1; const v = new Float32Array(cout.length);
      for (let i = 0; i <= N; i++) for (let j = -M; j <= M; j++) { const [x, y] = pt(i, (j / M) * marge); fortMax = Math.max(fortMax, (v[i * (2 * M + 1) + j + M] = Math.sqrt(lire(x, y)))); }
      const W = 2 * M + 1, fin1 = tour || forme, rai = fin1 ? 0.004 : 0.02, saut = fin1 ? 5 : 9;
      for (let i = 0; i <= N; i++) { let mx = 2; for (let j = 0; j < W; j++) mx = Math.max(mx, v[i * W + j]!); for (let j = 0; j < W; j++) { const s = 1 - v[i * W + j]! / mx + 0.12 * Math.abs(j - M) / M; if (!i) { cout[j] = s; continue; } let best = 1e9, q = j; for (let z = Math.max(0, j - saut); z <= Math.min(W - 1, j + saut); z++) { const e = cout[(i - 1) * W + z]! + rai * (z - j) ** 2; if (e < best) { best = e; q = z; } } cout[i * W + j] = s + best; prec[i * W + j] = q; } }
      let j = 0; for (let z = 1; z < W; z++) if (cout[N * W + z]! < cout[N * W + j]!) j = z;
      const e = new Float32Array(N + 1); for (let i = N; i >= 0; i--) { e[i] = ((j - M) / M) * marge; j = prec[i * W + j]!; }
      const e2 = e.map((x, i) => (i && i < N ? 0.25 * e[i - 1]! + 0.5 * x + 0.25 * e[i + 1]! : x)); lignes.push([...e2].map((x, i) => pt(i, x))); neufs.push(e2);
    }
    // Coins : rencontre des deux bords, prolongés depuis leurs premiers points sûrs.
    const droite = (p: Point[]) => { const n = p.length, x = p.reduce((s, q) => s + q[0], 0) / n, y = p.reduce((s, q) => s + q[1], 0) / n; let a = 0, b = 0, c = 0; for (const [i, j] of p) { a += (i - x) ** 2; b += (i - x) * (j - y); c += (j - y) ** 2; } const t = 0.5 * Math.atan2(2 * b, a - c); return [x, y, Math.cos(t), Math.sin(t)] as const; };
    const [H, D, B, G] = lignes as [Point[], Point[], Point[], Point[]], deb = (p: Point[]) => p.slice(2, 8), fin = (p: Point[]) => p.slice(N - 7, N - 1);
    const neuf = ([[deb(H), deb(G)], [fin(H), deb(D)], [fin(B), fin(D)], [deb(B), fin(G)]] as const).map(([p, q], i): Point => { const [x, y, a, b] = droite([...p]), [u, v, e, f] = droite([...q]), z = a * f - b * e; if (Math.abs(z) < 0.4) return coins[i]!; const t = ((u - x) * f - (v - y) * e) / z, n: Point = [x + a * t, y + b * t]; return Math.hypot(n[0] - coins[i]![0], n[1] - coins[i]![1]) < Math.max(r.l, r.h) * (tour === 2 ? 0.012 : 0.035) ? n : coins[i]!; });
    // Les écarts sont relus par rapport aux nouveaux coins.
    const inv = inverse(perspective(neuf)); bords = lignes.map((p, b) => { const q = p.map((z) => aller(inv, z[0], z[1])).map(([u, v]) => (b === 0 ? [u, v] : b === 2 ? [u, v - 1] : b === 3 ? [v, u] : [v, u - 1])), s = new Float32Array(N + 1); let i = 0; for (let n = 0; n <= N; n++) { const t = n / N; while (i < N - 1 && q[i + 1]![0]! < t) i++; const [a, x] = q[i]!, [c, y] = q[i + 1]!; s[n] = x! + (y! - x!) * borner((t - a!) / (c! - a! || 1), 0, 1); } s[0] = s[N] = 0; return s; });
    coins = neuf;
  }
  // Un bord hors de la photo, ou trop hésitant, est pris droit.
  bords = bords.map((b) => { let s = 0; for (let i = 1; i <= N; i++) s += Math.abs(b[i]! - b[i - 1]!); return s > 0.7 ? new Float32Array(N + 1) : b; });
  return { coins: coins.map(([x, y]) => [x * r.k, y * r.k]), bords, trouve: true };
}
/** Où se trouve, dans la photo, le point (u, v) de la feuille à plat. */
export function placer(c: Cadre): (u: number, v: number) => Point {
  const m = perspective(c.coins), val = (b: Float32Array, t: number) => { const x = borner(t, 0, 1) * N, i = Math.min(N - 1, Math.floor(x)); return b[i]! + (b[i + 1]! - b[i]!) * (x - i); }, [H, D, B, G] = c.bords as [Float32Array, Float32Array, Float32Array, Float32Array];
  const pres = c.trouve ? 0.0035 : 0;
  return (a, b) => { const u = pres + a * (1 - 2 * pres), v = pres + b * (1 - 2 * pres); return aller(m, u + (1 - u) * val(G, v) + u * val(D, v), v + (1 - v) * val(H, u) + v * val(B, u)); };
}
/** Relit la photo selon une carte de positions, calculée sur une grille puis complétée. */
function relire(im: Image4, l: number, h: number, ou: (u: number, v: number) => Point): Image4 {
  const P = 8, gl = Math.ceil(l / P) + 1, gh = Math.ceil(h / P) + 1, gx = new Float32Array(gl * gh), gy = new Float32Array(gl * gh), p = new Uint8ClampedArray(l * h * 4), s = im.p, L = im.l;
  for (let j = 0; j < gh; j++) for (let i = 0; i < gl; i++) { const [x, y] = ou((i * P) / l, (j * P) / h); gx[j * gl + i] = x - 0.5; gy[j * gl + i] = y - 0.5; }
  for (let y = 0; y < h; y++) { const j = Math.floor(y / P), fy = y / P - j; for (let x = 0; x < l; x++) {
    const i = Math.floor(x / P), fx = x / P - i, o = j * gl + i, a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, d = fx * fy;
    const X = borner(gx[o]! * a + gx[o + 1]! * b + gx[o + gl]! * c + gx[o + gl + 1]! * d, 0, L - 1.001), Y = borner(gy[o]! * a + gy[o + 1]! * b + gy[o + gl]! * c + gy[o + gl + 1]! * d, 0, im.h - 1.001), x0 = X | 0, y0 = Y | 0, dx = X - x0, dy = Y - y0, q = (y0 * L + x0) * 4, r = q + L * 4, t = (y * l + x) * 4;
    for (let n = 0; n < 3; n++) p[t + n] = (s[q + n]! * (1 - dx) + s[q + 4 + n]! * dx) * (1 - dy) + (s[r + n]! * (1 - dx) + s[r + 4 + n]! * dx) * dy; p[t + 3] = 255;
  } }
  return { l, h, p };
}
export function aplatir(im: Image4, c: Cadre, max = 2100, ou = placer(c)): Image4 {
  const r = c.trouve ? proportion(c.coins, im.l, im.h) : im.l / im.h, d = (i: number, j: number) => Math.hypot(c.coins[i]![0] - c.coins[j]![0], c.coins[i]![1] - c.coins[j]![1]), grand = borner(Math.max(d(0, 1), d(3, 2), d(1, 2), d(0, 3)) * 1.1, 600, max), l = Math.round(r > 1 ? grand : grand * r), h = Math.round(r > 1 ? grand / r : grand);
  return relire(im, l, h, ou);
}

/** Décalage vertical à appliquer pour que les lignes de texte soient droites. Null si la page est déjà droite ou n'a pas assez de texte. */
export function lignesCourbes(im: Image4): ((u: number, v: number) => number) | null {
  const { l, h, c } = reduire(im, 1000), g = c[1]!, fond = flou(extreme(g, l, h, 6, true), l, h, 6), encre = g.map((v, i) => { const e = 1 - v / Math.max(20, fond[i]!); return e > 0.12 ? Math.min(0.6, e) : 0; });
  const C = 26, R = 22, larg = l / C, prof: Float32Array[] = []; for (let i = 0; i < C; i++) { const p = new Float32Array(h), a = Math.floor(i * larg), b = Math.floor((i + 1) * larg); for (let y = 0; y < h; y++) { let s = 0; for (let x = a; x < b; x++) s += encre[y * l + x]!; p[y] = s / (b - a); } prof.push(p); }
  const E = 5, F = Math.round(h / 16), pas = new Float32Array((C - 1) * R), poids = new Float32Array((C - 1) * R);
  for (let r = 0; r < R; r++) { const y0 = Math.round(((r + 0.5) / R) * h); for (let i = 0; i < C - 1; i++) {
    const A = prof[i]!, B = prof[i + 1]!, val: number[] = []; let ea = 0, eb = 0, ma = 0, mb = 0, n = 0; for (let y = Math.max(E, y0 - F); y < Math.min(h - E, y0 + F); y++) { ma += A[y]!; mb += B[y]!; n++; } ma /= n; mb /= n;
    for (let y = Math.max(E, y0 - F); y < Math.min(h - E, y0 + F); y++) { ea += (A[y]! - ma) ** 2; eb += (B[y]! - mb) ** 2; }
    if (ea / n < 0.0008 || eb / n < 0.0008) continue;
    for (let e = -E; e <= E; e++) { let s = 0; for (let y = Math.max(E, y0 - F); y < Math.min(h - E, y0 + F); y++) s += (A[y]! - ma) * (B[y + e]! - mb); val.push(s / Math.sqrt(ea * eb)); }
    let m = 0; val.forEach((v, q) => { if (v > val[m]!) m = q; }); if (m === 0 || m === 2 * E || val[m]! < 0.45) continue;
    const a = val[m - 1]!, b = val[m]!, d = val[m + 1]!; pas[r * (C - 1) + i] = m - E + (0.5 * (a - d)) / (a - 2 * b + d || -1); poids[r * (C - 1) + i] = (b - 0.4) ** 2 * 4;
  } }
  if (poids.filter((p) => p > 0).length < 0.18 * poids.length) return null;
  // Pente lissée là où il n'y a pas de texte, puis additionnée de gauche à droite.
  const pente = new Float32Array(pas.length); for (let n = 0; n < 160; n++) for (let r = 0; r < R; r++) for (let i = 0; i < C - 1; i++) { const o = r * (C - 1) + i; let s = pas[o]! * poids[o]!, w = poids[o]! + 0.0005; for (const [q, ok, k] of [[o - 1, i > 0, 0.05], [o + 1, i < C - 2, 0.05], [o - C + 1, r > 0, 0.2], [o + C - 1, r < R - 1, 0.2]] as const) if (ok) { s += k * pente[q]!; w += k; } pente[o] = s / w; }
  const D = new Float32Array(C * R); let grand = 0; for (let r = 0; r < R; r++) { let s = 0, t = 0; for (let i = 0; i < C; i++) { if (i) s += pente[r * (C - 1) + i - 1]!; D[r * C + i] = s; t += s; } for (let i = 0; i < C; i++) { D[r * C + i]! -= t / C; grand = Math.max(grand, Math.abs(D[r * C + i]!)); } }
  if (grand < 0.8) return null;
  return (u, v) => { const x = borner(u * C - 0.5, 0, C - 1.001), y = borner(v * R - 0.5, 0, R - 1.001), i = x | 0, j = y | 0, a = x - i, b = y - j, o = j * C + i; return ((D[o]! * (1 - a) + D[o + 1]! * a) * (1 - b) + (D[o + C]! * (1 - a) + D[o + C + 1]! * a) * b) / h; };
}
/** Plus les lignes sont droites, plus l'encre se regroupe sur les mêmes rangées. */
export function rectitude(im: Image4): number { const { l, h, c } = reduire(im, 900), g = c[1]!, f = flou(extreme(g, l, h, 5, true), l, h, 5); let s = 0, t = 0, p = 0; for (let y = 0; y < h; y++) { let e = 0; for (let x = 0; x < l; x++) e += Math.max(0, 1 - g[y * l + x]! / Math.max(20, f[y * l + x]!) - 0.1); e /= l; t += e; if (y) s += (e - p) ** 2; p = e; } return s / (t * t || 1) * h; }
export function redresserLignes(im: Image4): { im: Image4; ou: (u: number, v: number) => Point } {
  let ou = (u: number, v: number): Point => [u, v], sortie = im, note = rectitude(im);
  for (let n = 0; n < 3; n++) { const d = lignesCourbes(sortie); if (!d) break; const avant = ou, neuf = (u: number, v: number): Point => avant(u, borner(v + d(u, v), 0, 1)), essai = relire(im, im.l, im.h, (u, v) => { const [a, b] = neuf(u, v); return [a * im.l, b * im.h]; }), r = rectitude(essai); if (r < note * 1.02) break; ou = neuf; sortie = essai; note = r; }
  return { im: sortie, ou };
}

/** Papier clair et régulier, sans ombre. Les couleurs et les photos d'identité restent. */
export function eclairer(im: Image4): Image4 {
  const l = 120, k = im.l / l, h = Math.max(8, Math.round(im.h / k)), blocs = [0, 1, 2].map(() => new Float32Array(l * h)), pas = Math.max(1, Math.floor(k / 6));
  // Par petit bloc : la moyenne des points les plus clairs, donc du papier entre les lettres.
  const som = new Float32Array(64), rs = [new Float32Array(64), new Float32Array(64), new Float32Array(64)];
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) {
    let n = 0; for (let j = Math.floor(y * k); j < Math.min(im.h, (y + 1) * k) && n < 64; j += pas) for (let i = Math.floor(x * k); i < Math.min(im.l, (x + 1) * k) && n < 64; i += pas) { const q = (j * im.l + i) * 4; som[n] = (rs[0]![n] = im.p[q]!) + (rs[1]![n] = im.p[q + 1]!) + (rs[2]![n] = im.p[q + 2]!); n++; }
    let mx = 0, mo = 0; for (let i = 0; i < n; i++) { mx = Math.max(mx, som[i]!); mo += som[i]! / n; } const s = (mx + mo) / 2 - 1; let c = 0, a = 0, b = 0, d = 0; for (let i = 0; i < n; i++) if (som[i]! >= s) { c++; a += rs[0]![i]!; b += rs[1]![i]!; d += rs[2]![i]!; } const o = y * l + x; blocs[0]![o] = c ? a / c : 255; blocs[1]![o] = c ? b / c : 255; blocs[2]![o] = c ? d / c : 255;
  }
  // Le fond du papier : texte et petites images effacés. Une ombre, plus large, reste donc mesurée puis corrigée.
  const petit = blocs.map((b) => extreme(extreme(b, l, h, 3, true), l, h, 3, false)), grand = blocs.map((b) => extreme(extreme(b, l, h, 26, true), l, h, 26, false));
  // Une tache sombre entourée de papier est une photo ou un logo : on y garde l'éclairage du papier autour. Une ombre, elle, vient toujours d'un bord.
  const lum = petit[0]!.map((_, i) => (petit[0]![i]! + petit[1]![i]! + petit[2]![i]!) / (grand[0]![i]! + grand[1]![i]! + grand[2]![i]! + 1)), vu = new Uint8Array(l * h), papier = new Float32Array(l * h).fill(1);
  for (let i = 0; i < l * h; i++) if (!vu[i] && lum[i]! < 0.86) { const t = [i]; vu[i] = 1; let bord = false, x0 = l, x1 = 0, y0 = h, y1 = 0; for (let n = 0; n < t.length; n++) { const q = t[n]!, x = q % l, y = (q - x) / l; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); if (x < 2 || y < 2 || x > l - 3 || y > h - 3) bord = true; for (const [z, ok] of [[q - 1, x > 0], [q + 1, x < l - 1], [q - l, y > 0], [q + l, y < h - 1]] as const) if (ok && !vu[z] && lum[z]! < 0.86) { vu[z] = 1; t.push(z); } } if (!bord && t.length > 12 && x1 - x0 < l * 0.6 && y1 - y0 < h * 0.8) for (let y = Math.max(0, y0 - 2); y <= Math.min(h - 1, y1 + 2); y++) for (let x = Math.max(0, x0 - 2); x <= Math.min(l - 1, x1 + 2); x++) papier[y * l + x] = 0; }
  const boucher = (b: Float32Array) => { if (papier.every((x) => x)) return b; let r = b, w = papier; const a = b.map((v, i) => v * papier[i]!); for (const R of [3, 8, 20, 50]) { const n = flou(a, l, h, R), d = flou(papier, l, h, R), pr = r, pw = w; r = r.map((v, i) => (pw[i] ? v : d[i]! > 0.02 ? n[i]! / d[i]! : pr[i]!)); w = w.map((v, i) => (v || d[i]! > 0.02 ? 1 : 0)); } return r; };
  const fond = petit.map((b) => flou(boucher(b), l, h, 2));
  // Teinte du papier : une lampe jaune est corrigée, un papier de couleur garde sa couleur.
  const teinte = [0, 1, 2].map((n) => rang(fond[n]!, 0.6)), M = Math.max(...teinte), sat = 1 - Math.min(...teinte) / M, garde = borner((sat - 0.3) / 0.15, 0, 1), but = teinte.map((t) => 246 * (1 - garde + garde * (t / M)));
  const p = new Uint8ClampedArray(im.p.length), courbe = new Uint8ClampedArray(1024); for (let i = 0; i < 1024; i++) { const x = i / 1023; courbe[i] = 255 * borner((x - 0.06) / 0.86, 0, 1) ** 1.08; }
  for (let y = 0; y < im.h; y++) { const Y = borner(y / k - 0.5, 0, h - 1.001), j = Y | 0, fy = Y - j; for (let x = 0; x < im.l; x++) { const X = borner(x / k - 0.5, 0, l - 1.001), i = X | 0, fx = X - i, o = j * l + i, q = (y * im.l + x) * 4; for (let n = 0; n < 3; n++) { const f = fond[n]!, b = (f[o]! * (1 - fx) + f[o + 1]! * fx) * (1 - fy) + (f[o + l]! * (1 - fx) + f[o + l + 1]! * fx) * fy; p[q + n] = courbe[Math.min(1023, (im.p[q + n]! * Math.min(7, but[n]! / Math.max(12, b)) * 4) | 0)]!; } p[q + 3] = 255; } }
  return raviver({ l: im.l, h: im.h, p });
}
/** Rend les lettres un peu plus nettes. */
function raviver(im: Image4): Image4 {
  const { l, h, p } = im, s = new Float32Array(l * h); for (let i = 0; i < l * h; i++) s[i] = 0.3 * p[i * 4]! + 0.59 * p[i * 4 + 1]! + 0.11 * p[i * 4 + 2]!; const f = flou(s, l, h, 1), r = new Uint8ClampedArray(p); for (let i = 0; i < l * h; i++) { const d = s[i]! - f[i]!, e = Math.abs(d) < 3 ? 0 : d * 0.7; for (let n = 0; n < 3; n++) r[i * 4 + n] = p[i * 4 + n]! + e; } return { l, h, p: r };
}
/** De 0 (flou) à 1 (net) : part du contraste franchie d'un point au suivant, sur les lettres les plus marquées. */
export function nettete(im: Image4): number {
  const { l, h, p } = im, n: number[] = [], v = (x: number, y: number) => p[(y * l + x) * 4 + 1]!;
  for (let y = 6; y < h - 6; y += 3) for (let x = 6; x < l - 6; x += 3) { let a = 255, b = 0, g = 0, q = 0; for (let i = -5; i <= 5; i++) { const w = v(x + i, y); a = Math.min(a, w); b = Math.max(b, w); if (i > -5) g = Math.max(g, Math.abs(w - q)); q = w; } if (b - a > 28) n.push(g / (b - a)); }
  if (n.length < 200) return 1; n.sort((a, b) => a - b); return n[Math.floor(n.length * 0.6)]!;
}
export interface Scan { im: Image4; cadre: Cadre; net: number; ou: (u: number, v: number) => Point }
/** `souffler` rend la main à l'écran entre deux étapes. */
export async function scanner(im: Image4, coins?: Point[], souffler: () => Promise<void> = async () => {}): Promise<Scan> {
  const cadre = coins ? suivre(im, coins, 0.11) : trouver(im); await souffler();
  // Les réglages se font sur une petite copie ; la photo n'est relue en grand qu'une fois, pour rester nette.
  const p = placer(cadre), droit = redresserLignes(aplatir(im, cadre, 1000, p)); await souffler();
  const ou = (u: number, v: number) => p(...droit.ou(u, v)), plat = aplatir(im, cadre, 2100, ou), net = nettete(plat); await souffler();
  return { im: eclairer(plat), cadre, net, ou };
}
/** Quatre coins dans le bon ordre, sans croisement : sinon le papier serait retourné. */
export const cadreValable = (c: Point[]) => c.every((b, i) => { const a = c[(i + 3) % 4]!, e = c[(i + 1) % 4]!, x = e[0] - b[0], y = e[1] - b[1], u = a[0] - b[0], v = a[1] - b[1]; return (x * v - y * u) / (Math.hypot(x, y) * Math.hypot(u, v) || 1) > 0.25; });
/** Un quart de tour vers la droite. */
export function tournerImage(im: Image4): Image4 { const { l, h } = im, a = new Uint32Array(im.p.buffer, im.p.byteOffset, l * h), b = new Uint32Array(l * h); for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) b[x * h + h - 1 - y] = a[y * l + x]!; return { l: h, h: l, p: new Uint8ClampedArray(b.buffer) }; }
/** En dessous, les lettres sont trop floues pour être lues. */
export const NET_MIN = 0.32;
