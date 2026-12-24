'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';

const TRACES: Record<string, string> = {
  appel: 'M6 3h3l2 5-2.5 1.5a11 11 0 0 0 5 5L15 12l5 2v3a3 3 0 0 1-3 3A14 14 0 0 1 3 6a3 3 0 0 1 3-3z',
  sms: 'M4 5h16v11H9l-5 4z', mail: 'M3 6h18v12H3zM3 7l9 6 9-6', whatsapp: 'M4 20l1.5-4A8 8 0 1 1 9 19.3z', autre: 'M12 8v5M12 16v.5M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  ok: 'M5 12.5l4.5 4.5L19 7', non: 'M6 6l12 12M18 6L6 18', attente: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', retour: 'M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2',
  alerte: 'M12 4l9 16H3zM12 10v4M12 17v.5', rien: 'M7 12h10', loupe: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5', copie: 'M8 8h12v12H8zM4 16V4h12', document: 'M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7', fichier: 'M12 16V5M7 10l5-5 5 5M4 19h16',
  personne: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21a8 8 0 0 1 16 0', calendrier: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
};
export function Icone({ nom, taille = 16 }: { nom: string; taille?: number }) {
  return <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={TRACES[nom] ?? TRACES.autre} /></svg>;
}
/** Code couleur unique : gris à faire, bleu en attente, orange à relancer, rouge en retard, vert confirmé. */
export type Ton = 'gris' | 'bleu' | 'orange' | 'rouge' | 'vert';
export const Etiquette = ({ ton, icone, children }: { ton: Ton; icone?: string; children: ReactNode }) => <span className={`etiquette ${ton}`}>{icone && <Icone nom={icone} taille={14} />}{children}</span>;

export function Boite({ titre, fermer, large, children }: { titre: string; fermer: () => void; large?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  // À la fermeture, on revient là où l'on était dans la page.
  useEffect(() => { const d = ref.current!, avant = document.activeElement as HTMLElement | null; if (!d.open) d.showModal(); return () => { d.close(); if (avant?.isConnected) avant.focus({ preventScroll: true }); }; }, []);
  return (
    <dialog ref={ref} className={large ? 'boite large' : 'boite'} aria-label={titre} onCancel={(e) => { e.preventDefault(); fermer(); }} onMouseDown={(e) => { if (e.target === ref.current) fermer(); }}>
      <div className="boite-corps">
        <header><h2>{titre}</h2><button className="discret" onClick={fermer} aria-label="Fermer"><Icone nom="non" /></button></header>
        {children}
      </div>
    </dialog>
  );
}
export function Copier({ texte, children = 'Copier', className = '' }: { texte: string; children?: ReactNode; className?: string }) {
  const [ok, setOk] = useState(false);
  return <button type="button" className={className} title="Copier" onClick={async () => {
    try { await navigator.clipboard.writeText(texte); } catch {
      const z = document.createElement('textarea'); z.value = texte; (document.querySelector('dialog[open]') ?? document.body).append(z); z.select(); document.execCommand('copy'); z.remove();
    }
    setOk(true); setTimeout(() => setOk(false), 1500);
  }}>{ok ? 'Copié' : children}</button>;
}
export const Vide = ({ children }: { children: ReactNode }) => <p className="vide">{children}</p>;
