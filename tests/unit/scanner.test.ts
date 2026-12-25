// Scanner : fausses photos dessinées par ordinateur, dont la position vraie de chaque point est connue.
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { cadreValable, eclairer, NET_MIN, scanner, tournerImage, type Image4, type Point } from '@/lib/scanner';

const vrai = JSON.parse(readFileSync('tests/photos/positions.json', 'utf8')) as Record<string, [number, number, number, number][]>;
const lire = async (n: string): Promise<Image4> => { const { data, info } = await sharp(`tests/photos/${n}.jpg`).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { l: info.width, h: info.height, p: new Uint8ClampedArray(data) }; };
/** Écart entre la position trouvée et la vraie, en part de la hauteur de la feuille. */
const ecart = (n: string, ou: (u: number, v: number) => Point) => { const g = vrai[n]!, t = Math.hypot(g[20]![2] - g[0]![2], g[20]![3] - g[0]![3]), e = g.map(([u, v, x, y]) => { const [a, b] = ou(u, v); return Math.hypot(a - x, b - y) / t; }); return e.reduce((s, x) => s + x, 0) / e.length; };

describe('scanner', () => {
  it.each([['rouleau-v', 0.03, 'feuille en rouleau'], ['plis-v', 0.015, 'feuille pliée en trois, ombre de la main'], ['bord-diag', 0.03, 'coin relevé'], ['plat-nappe', 0.015, 'nappe à carreaux'], ['carte-bois', 0.015, 'petite carte']] as [string, number, string][])('%s remise à plat à %f près (%s)', async (n, max) => {
    const r = await scanner(await lire(n)); expect(r.cadre.trouve).toBe(true); expect(ecart(n, r.ou)).toBeLessThan(max); expect(r.net).toBeGreaterThan(NET_MIN);
    expect(r.im.l / r.im.h).toBeCloseTo(n === 'carte-bois' ? 1.585 : n === 'rouleau-v' ? 0.67 : 0.707, n === 'rouleau-v' ? 0 : 2);
  }, 30000);
  it('bords invisibles : le scanner le dit, et les coins placés à la main suffisent', async () => {
    const im = await lire('carte-blanc'); expect((await scanner(im)).cadre.trouve).toBe(false);
    const g = vrai['carte-blanc']!, r = await scanner(im, [0, 4, 24, 20].map((i): Point => [g[i]![2] + 9, g[i]![3] - 7])); expect(ecart('carte-blanc', r.ou)).toBeLessThan(0.04);
  }, 30000);
  it('photo floue : signalée', async () => expect((await scanner(await lire('floue'))).net).toBeLessThan(NET_MIN), 30000);
  it('la photo d’identité garde ses couleurs, le papier devient blanc', async () => {
    const r = (await scanner(await lire('carte-bois'))).im, px = (u: number, v: number) => { const q = (Math.round(v * r.h) * r.l + Math.round(u * r.l)) * 4; return [...r.p.slice(q, q + 3)]; };
    const visage = px(0.175, 0.44), papier = px(0.8, 0.85); expect(Math.min(...papier)).toBeGreaterThan(225); expect(visage[0]! - visage[2]!).toBeGreaterThan(50); expect(Math.max(...px(0.06, 0.25))).toBeLessThan(215);
  }, 30000);
  it('image vide, minuscule ou unie : aucune panne, rien n’est coupé', async () => { for (const [l, h] of [[40, 30], [600, 400]] as const) { const r = await scanner({ l, h, p: new Uint8ClampedArray(l * h * 4).fill(200) }); expect(r.cadre.trouve).toBe(false); expect(r.im.p.every((x) => x > 200)).toBe(true); } });
  it('quatre quarts de tour rendent la même image ; coins croisés refusés', async () => { const im = eclairer({ l: 40, h: 20, p: new Uint8ClampedArray(3200).map((_, i) => (i * 7) % 256) }); let t = im; for (let i = 0; i < 4; i++) t = tournerImage(t); expect([t.l, t.h]).toEqual([40, 20]); expect(Buffer.from(t.p).equals(Buffer.from(im.p))).toBe(true); expect(cadreValable([[0, 0], [9, 0], [9, 9], [0, 9]])).toBe(true); expect(cadreValable([[9, 0], [0, 0], [9, 9], [0, 9]])).toBe(false); });
});
