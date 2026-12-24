'use client';
import type { ReactNode } from 'react';
import { useOutil } from '@/composants/outil';
import { FournisseurSuivi } from '@/composants/suivi/etat';
import { Chiffres } from '@/composants/suivi/chiffres';
import './suivi.css';
/** Les dossiers ne sont lus que par la personne chargée du suivi. Les autres rôles n'ont que des nombres. La base l'impose. */
export default function CadreSuivi({ children }: { children: ReactNode }) { const o = useOutil(); return o.moi.role === 'accompagnement' ? <FournisseurSuivi>{children}</FournisseurSuivi> : o.admin ? <Chiffres /> : null; }
