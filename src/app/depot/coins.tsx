'use client';
// Réglage des quatre coins, au doigt, à la souris ou avec les flèches du clavier. Une loupe montre ce que le doigt cache.
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cadreValable, type Image4, type Point } from '@/lib/scanner';

const NOMS = ['en haut à gauche', 'en haut à droite', 'en bas à droite', 'en bas à gauche'], ZOOM = 3, LOUPE = 120;
export function Coins({ url, photo, depart, valider, fermer }: { url: string; photo: Image4; depart?: Point[]; valider: (c: Point[]) => void; fermer: () => void }) {
  const cadre = useRef<HTMLDivElement>(null), [coins, setCoins] = useState<Point[]>(() => { const c = (depart ?? []).map(([x, y]): Point => [Math.min(1, Math.max(0, x / photo.l)), Math.min(1, Math.max(0, y / photo.h))]), plein = c.length !== 4 || c.every(([x, y]) => (x < 0.01 || x > 0.99) && (y < 0.01 || y > 0.99)); return plein ? [[0.12, 0.12], [0.88, 0.12], [0.88, 0.88], [0.12, 0.88]] : c; }), [pris, setPris] = useState(-1);
  const bouger = (i: number, x: number, y: number) => setCoins((l) => { const n = l.map((c, j): Point => (j === i ? [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))] : c)); return cadreValable(n.map(([a, b]) => [a * photo.l, b * photo.h])) ? n : l; });
  const glisser = (e: PointerEvent, i: number) => { if (pris !== i || !cadre.current) return; const r = cadre.current.getBoundingClientRect(); bouger(i, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); };
  const clavier = (e: KeyboardEvent, i: number) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); const k = e.shiftKey ? 0.03 : 0.005; bouger(i, coins[i]![0] + d[0]! * k, coins[i]![1] + d[1]! * k); };
  const larg = cadre.current?.clientWidth ?? 0, haut = cadre.current?.clientHeight ?? 0, c = coins[pris];
  return <><p>Placez les quatre points sur les coins du papier.</p>
    <div className="depot-coins" ref={cadre}><img src={url} alt="Votre photo" draggable={false} />
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon points={coins.map(([x, y]) => `${x * 100},${y * 100}`).join(' ')} /></svg>
      {coins.map(([x, y], i) => <button key={i} type="button" className="depot-coin" aria-label={`Coin ${NOMS[i]}. Flèches du clavier pour le déplacer.`} style={{ left: `${x * 100}%`, top: `${y * 100}%` }} onKeyDown={(e) => clavier(e, i)}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setPris(i); }} onPointerMove={(e) => glisser(e, i)} onPointerUp={() => setPris(-1)} onPointerCancel={() => setPris(-1)}><i /></button>)}
      {c && <div className="depot-loupe" aria-hidden="true" style={{ [c[0] < 0.5 ? 'right' : 'left']: 6, [c[1] < 0.5 ? 'bottom' : 'top']: 6, width: LOUPE, height: LOUPE, backgroundImage: `url(${url})`, backgroundSize: `${larg * ZOOM}px ${haut * ZOOM}px`, backgroundPosition: `${LOUPE / 2 - c[0] * larg * ZOOM}px ${LOUPE / 2 - c[1] * haut * ZOOM}px` }} />}
    </div>
    <div className="depot-choix"><button onClick={fermer}>Annuler</button><button className="principal" onClick={() => valider(coins.map(([x, y]) => [x * photo.l, y * photo.h]))}>Remettre à plat</button></div></>;
}
