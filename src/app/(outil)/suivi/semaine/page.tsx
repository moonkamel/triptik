'use client';
import { useState, type DragEvent } from 'react';
import { ouvrirBarre } from '@/composants/barre';
import { Icone } from '@/composants/base';
import { useOutil } from '@/composants/outil';
import { LienDossier, nomDe } from '@/composants/suivi/elements';
import { useSuivi } from '@/composants/suivi/etat';
import { Preparation } from '@/composants/suivi/preparation';
import { PrevenirReport, Reporter } from '@/composants/suivi/prevenir';
import { dateChiffres, dateLongue, estFerie, heure, jourParis, plusJours } from '@/lib/dates';
import { agendaIcs, deplacer, lundi, semaine, voisin, type Rdv } from '@/lib/social/semaine';

type Fenetre = { quoi: 'prevenir'; r: Rdv; quand: string } | { quoi: 'preparer' | 'date'; r: Rdv };
export default function Semaine() {
  const o = useOutil(), s = useSuivi(), auj = jourParis(o.maintenant), [debut, setDebut] = useState(() => { const l = lundi(auj); return [0, 6].includes(new Date(auj + 'T12:00:00Z').getUTCDay()) ? plusJours(l, 7) : l; });
  const [tire, setTire] = useState<Rdv | null>(null), [cible, setCible] = useState(''), [fenetre, setFenetre] = useState<Fenetre | null>(null), [occupe, setOccupe] = useState(false);
  const jours = semaine(debut, s.dossiers, s.evenements), prevus = jours.flatMap((j) => j.rdv).filter((r) => !r.e.fait), fin = plusJours(debut, 4), permis = (r: Rdv, jour: string) => jour !== r.jour && jour >= auj && deplacer(r.e.quand, jour) > o.maintenant.toISOString();
  async function bouger(r: Rdv, jour: string) {
    if (occupe || !permis(r, jour)) return;
    setOccupe(true); const quand = deplacer(r.e.quand, jour);
    if (await s.modifier('suivi_evenements', r.e, { quand }, '')) { if (jour < debut || jour > plusJours(debut, 6)) setDebut(lundi(jour)); setFenetre({ quoi: 'prevenir', r, quand }); }
    setOccupe(false);
  }
  const exporter = () => { const u = URL.createObjectURL(new Blob([agendaIcs(prevus, o.maintenant)], { type: 'text/calendar' })), a = document.createElement('a'); a.href = u; a.download = `rendez-vous-${debut}.ics`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000); o.dire('Fichier agenda téléchargé, avec les prénoms seulement.'); };
  const sur = (jour: string) => ({ onDragOver: (x: DragEvent) => { if (tire && permis(tire, jour)) { x.preventDefault(); if (cible !== jour) setCible(jour); } }, onDragLeave: (x: DragEvent) => { if (!x.currentTarget.contains(x.relatedTarget as Node)) setCible(''); }, onDrop: (x: DragEvent) => { x.preventDefault(); setCible(''); if (tire) void bouger(tire, jour); setTire(null); } });
  return <main id="contenu" className="suivi"><div className="titre"><div><h1>Ma semaine</h1><p className="date-jour">Du {dateLongue(debut)} au {dateLongue(fin)}</p></div>
      <div className="rangee"><button aria-label="Semaine précédente" onClick={() => setDebut(plusJours(debut, -7))}><Icone nom="gauche" /></button><button onClick={() => setDebut(lundi(auj))} disabled={debut === lundi(auj)}>Cette semaine</button><button aria-label="Semaine suivante" onClick={() => setDebut(plusJours(debut, 7))}><Icone nom="droite" /></button><button disabled={!prevus.length} onClick={exporter}><Icone nom="calendrier" /> Fichier agenda</button><button className="principal" onClick={() => ouvrirBarre('rdv ')}>Nouveau rendez-vous</button></div></div>
    <ol className="semaine" style={{ '--n': jours.length } as React.CSSProperties}>{jours.map(({ jour, rdv }) => <li key={jour} className={`jour${jour === auj ? ' auj' : ''}${cible === jour ? ' cible' : ''}${jour < auj ? ' passe' : ''}`} {...sur(jour)}><h2>{dateLongue(jour)}{jour === auj && <span> aujourd&apos;hui</span>}{estFerie(jour) && <span> férié</span>}</h2>
      {rdv.length ? <ul>{rdv.map((r) => { const { e, d } = r, avant = voisin(jour, -1), apres = voisin(jour, 1); return <li key={e.id} className={`rdv${e.fait ? ' fait' : ''}`} draggable={!e.fait && !occupe} onDragStart={(x) => { x.dataTransfer.effectAllowed = 'move'; x.dataTransfer.setData('text/plain', ''); setTire(r); }} onDragEnd={() => { setTire(null); setCible(''); }}>
        <p><b>{heure(e.quand)}</b> <LienDossier d={d} /></p>{e.texte && <p>{e.texte}</p>}
        {e.fait ? <p className="aide">A eu lieu</p> : <div className="rdv-gestes"><button className="discret" aria-label={`Avancer ${nomDe(d)} au ${dateLongue(avant)}`} disabled={occupe || !permis(r, avant)} onClick={() => void bouger(r, avant)}><Icone nom="gauche" /></button><button className="discret" onClick={() => setFenetre({ quoi: 'preparer', r })}>Préparer</button><button className="discret" aria-label={`Choisir une autre date pour ${nomDe(d)}`} onClick={() => setFenetre({ quoi: 'date', r })}><Icone nom="calendrier" /></button><button className="discret" aria-label={`Reculer ${nomDe(d)} au ${dateLongue(apres)}`} disabled={occupe || !permis(r, apres)} onClick={() => void bouger(r, apres)}><Icone nom="droite" /></button></div>}</li>; })}</ul> : <p className="jour-vide">Libre</p>}</li>)}</ol>
    <p className="aide">Glissez un rendez-vous vers un autre jour, ou utilisez les flèches. Un message à relire s&apos;ouvre ensuite : rien ne part sans vous.<span className="invisible"> Semaine du {dateChiffres(debut)}.</span></p>
    {fenetre?.quoi === 'prevenir' && <PrevenirReport e={fenetre.r.e} d={fenetre.r.d} quand={fenetre.quand} fermer={() => setFenetre(null)} />}{fenetre?.quoi === 'preparer' && <Preparation d={fenetre.r.d} e={fenetre.r.e} fermer={() => setFenetre(null)} />}{fenetre?.quoi === 'date' && <Reporter e={fenetre.r.e} d={fenetre.r.d} fermer={() => setFenetre(null)} />}
  </main>;
}
