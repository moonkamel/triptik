'use client';
// Une carte à la fois : une situation, un geste principal, puis la carte suivante arrive.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { jourParis } from '@/lib/dates';
import { messageNouvelles } from '@/lib/social/semaine';
import type { Tache } from '@/lib/social/journee';
import type { Dossier, Evenement } from '@/lib/social/types';
import { afficherTelephone } from '@/lib/telephone';
import { ouvrirBarre } from '../barre';
import { Icone } from '../base';
import { useOutil } from '../outil';
import { useGestes } from './actions';
import { nomDe, Pastille, versDemande, versDossier } from './elements';
import { glisser, useSuivi, type Pile } from './etat';
import { Prevenir, Reporter, useSignature } from './prevenir';
import { Preparation } from './preparation';

/** La pile du jour : les cartes remises à plus tard passent à la fin. */
export function usePile(t: Tache[]) {
  const o = useOutil(), s = useSuivi(), auj = jourParis(o.maintenant), dujour = (p: Pile): Pile => (p.jour === auj ? p : { jour: auj, tard: [], faits: 0 }), pile = dujour(s.pile), rang = (k: Tache) => pile.tard.lastIndexOf(k.cle);
  return { liste: [...t].sort((a, b) => rang(a) - rang(b)), faits: pile.faits, fait: (n: number) => s.setPile((p) => { const x = dujour(p); return { ...x, faits: Math.max(0, x.faits + n) }; }), tard: (k: Tache) => glisser(() => s.setPile((p) => { const x = dujour(p); return { ...x, tard: [...x.tard.filter((y) => y !== k.cle), k.cle] }; })) };
}
const TON = { rouge: ['alerte', 'En retard'], orange: ['attente', 'À faire'], bleu: ['calendrier', "Aujourd'hui"] } as const;
export function CarteFocus({ t }: { t: Tache[] }) {
  const p = usePile(t), s = useSuivi(), g = useGestes(), [moi, tel] = useSignature(), [occupe, setOccupe] = useState(false), [boite, setBoite] = useState<{ quoi: 'preparer' | 'ecrire' | 'reporter'; d: Dossier; e?: Evenement } | null>(null), titre = useRef<HTMLHeadingElement>(null);
  const k = p.liste[0], cle = k?.cle, [prete, setPrete] = useState('');
  // Une carte qui arrive attend un instant : un double clic ne doit pas agir sur la personne suivante.
  useEffect(() => { const i = setTimeout(() => setPrete(cle ?? ''), 350); return () => clearTimeout(i); }, [cle]);
  const total = p.faits + p.liste.length;
  const jauge = total > 0 && <div className="pile-jauge"><progress max={total} value={p.faits} aria-label="Avancement de la journée" /><span>{p.faits} sur {total}</span></div>;
  // Les boîtes gardent la personne choisie : la pile peut avancer pendant qu'elles sont ouvertes.
  const fermer = () => setBoite(null), d0 = boite && (s.dossiers.find((y) => y.id === boite.d.id) ?? boite.d);
  const boites = boite && d0 && (boite.quoi === 'preparer' ? <Preparation d={d0} e={boite.e} fermer={fermer} /> : boite.quoi === 'reporter' ? <Reporter e={boite.e!} d={d0} fermer={fermer} />
    : <Prevenir d={d0} titre={`Prendre des nouvelles : ${nomDe(d0)}`} depart={messageNouvelles(d0, moi, tel)} trace="Message pour prendre des nouvelles" fermer={fermer} envoye={() => p.fait(1)} />);
  if (!k) return <><div className="pile"><section className="carte-focus finie"><Icone nom="ok" taille={44} /><h2>{p.faits ? 'Tout est fait pour aujourd’hui' : 'Rien d’urgent aujourd’hui'}</h2><p>{p.faits ? `${p.faits} action${p.faits > 1 ? 's' : ''} terminée${p.faits > 1 ? 's' : ''}.` : 'La prochaine carte arrivera ici.'}</p><p className="rangee"><Link className="bouton jaune" href="/suivi/semaine">Voir ma semaine</Link></p></section>{jauge}</div>{boites}</>;
  const d = k.dossier, x = k.demarche, e = k.evenement;
  // Le compteur avance si le geste réussit, et recule si on l'annule.
  const geste = async (f: (recule: () => void) => Promise<boolean>) => { if (occupe) return; setOccupe(true); if (await f(() => p.fait(-1))) { p.fait(1); requestAnimationFrame(() => titre.current?.focus({ preventScroll: true })); } setOccupe(false); };
  const B = ({ nom, faire, jaune }: { nom: string; faire: () => void; jaune?: boolean }) => <button className={jaune ? 'jaune' : ''} disabled={occupe || prete !== k.cle} onClick={faire}>{nom}</button>;
  const gestes = e ? (k.ton === 'orange'
      ? <><B jaune nom="Oui, il a eu lieu" faire={() => void geste((r) => s.modifier('suivi_evenements', e, { fait: true }, 'Rendez-vous confirmé', { fait: false }, r))} /><B nom="Non, changer la date" faire={() => setBoite({ quoi: 'reporter', d, e })} /></>
      : <><B jaune nom="Préparer" faire={() => setBoite({ quoi: 'preparer', d, e })} /><B nom="A eu lieu" faire={() => void geste((r) => s.modifier('suivi_evenements', e, { fait: true }, 'Rendez-vous confirmé', { fait: false }, r))} /></>)
    : x ? (x.etat === 'deposee' ? <><B jaune nom="J'ai relancé" faire={() => void geste((r) => g.relancer(x, r))} /><B nom="Démarche terminée" faire={() => void geste((r) => g.finir(x, r))} /></>
      : x.etat === 'bloquee' ? <B jaune nom="C'est débloqué" faire={() => void geste((r) => g.debloquer(x, r))} />
      : <><B jaune nom="Demande déposée" faire={() => void geste((r) => g.deposer(x, r))} /></>)
    : k.cle.startsWith('silence') ? <><B jaune nom="Écrire" faire={() => setBoite({ quoi: 'ecrire', d, e })} /><B nom="Noter un appel" faire={() => ouvrirBarre(`appel ${nomDe(d)}, `)} /></> : null;
  return <><div className="pile" data-reste={Math.min(3, p.liste.length)}><section key={k.cle} className="carte-focus" aria-label="Carte du moment">
      <p className={`carte-ton ${k.ton}`}><Icone nom={TON[k.ton][0]} taille={20} /> {TON[k.ton][1]}</p>
      <h2 ref={titre} tabIndex={-1}>{k.titre}</h2><p>{k.detail}</p>
      <Link className="carte-qui" href={versDossier(d.id)}><Pastille d={d} /><span><strong>{nomDe(d)}</strong><span>{s.groupes.find((y) => y.id === d.groupe_id)?.nom}</span></span></Link>
      <div className="rangee carte-gestes">{gestes}{x && <Link className="bouton" href={versDemande(x.id)}>Ouvrir la demande</Link>}{!gestes && <Link className="bouton jaune" href={versDossier(d.id)}>Ouvrir le dossier</Link>}{d.telephone && <a className="bouton" href={`tel:${d.telephone}`} aria-label={`Appeler ${nomDe(d)}`}><Icone nom="appel" /> {afficherTelephone(d.telephone)}</a>}{p.liste.length > 1 && <B nom="Plus tard" faire={() => p.tard(k)} />}</div>
    </section>{jauge}
  </div>{boites}</>;
}
