'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Vide } from '@/composants/base';
import { Atelier } from '@/composants/suivi/atelier';
import { useSuivi } from '@/composants/suivi/etat';

export default function PageDemande() {
  const s = useSuivi(), [id, setId] = useState<string | null>(null);
  useEffect(() => { const lire = () => setId(location.hash.slice(1)); lire(); addEventListener('hashchange', lire); return () => removeEventListener('hashchange', lire); }, []);
  if (id === null) return <main id="contenu" className="suivi" />;
  const x = s.demarches.find((k) => k.id === id), d = x && s.dossiers.find((k) => k.id === x.dossier_id);
  return x && d ? <Atelier key={x.id} x={x} d={d} /> : <main id="contenu" className="suivi"><Vide>Cette demande n&apos;existe pas ou plus.</Vide><p className="centre"><Link href="/suivi/demandes">Voir toutes les demandes</Link></p></main>;
}
