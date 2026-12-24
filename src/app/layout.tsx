import type { Metadata } from 'next';
import { headers } from 'next/headers';
import '@fontsource-variable/figtree';
import './style.css';
import './interface.css';

export const metadata: Metadata = { title: 'Triptik', robots: { index: false, follow: false } };
export default async function Racine({ children }: { children: React.ReactNode }) {
  await headers(); // rendu à la demande : nécessaire pour la protection des scripts
  return <html lang="fr"><body>{children}</body></html>;
}
