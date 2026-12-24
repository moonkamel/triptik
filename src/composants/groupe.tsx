'use client';
import { useMemo, useRef, useState } from 'react';
import { compterSms, economiser, lienMail, lienSms } from '@/lib/messages';
import { estMobile } from '@/lib/telephone';
import { Boite, Etiquette } from './base';
import { useEnvoyer, usePreparer } from './message';
import { texteErreur, useOutil } from './outil';

/** Relance de plusieurs personnes : aperçu de chaque message, puis confirmation. */
export function Groupe({ ids, quoi, fermer }: { ids: string[]; quoi: 'candidat' | 'prescripteur'; fermer: () => void }) {
  const o = useOutil(), preparer = usePreparer(), envoyer = useEnvoyer();
  const [exclus, setExclus] = useState(new Set<string>()), [etat, setEtat] = useState(new Map<string, string>()), [confirme, setConfirme] = useState(false), [occupe, setOccupe] = useState(false);
  const cles = useRef(new Map<string, string>());
  // Figé à l'ouverture : la liste ne bouge pas pendant qu'on l'envoie.
  const lots = useMemo(() => {
    if (quoi === 'candidat') return ids.map((id) => { const a = o.etats.get(id)?.action; return { cle: id, candidats: [id], cible: 'candidat' as const, prescripteur: null, canal: 'sms' as const, modele: a?.cible === 'candidat' && a.modele ? a.modele : o.candidats.get(id)?.etape === 'convoque' ? 'rappel_evaluation' : 'relance' }; });
    const m = new Map<string, string[]>();
    for (const id of ids) { const p = o.candidats.get(id)?.prescripteur_id ?? 'aucun'; m.set(p, [...(m.get(p) ?? []), id]); }
    return [...m].filter(([p]) => p !== 'aucun').map(([p, l]) => {
      const x = o.prescripteurs.get(p), a = o.etats.get(l[0])?.action, canal = (l.length === 1 && a?.cible === 'prescripteur' && a.canal !== 'appel' ? a.canal : x?.email ? 'mail' : estMobile(x?.telephone ?? '') ? 'sms' : 'mail') as 'sms' | 'mail';
      return { cle: p, candidats: l, cible: 'prescripteur' as const, prescripteur: p, canal, modele: l.length > 1 ? 'prescripteur_groupe' : a?.cible === 'prescripteur' && a.modele ? a.modele : 'prescripteur_injoignable' };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const vues = lots.map((l) => ({ l, x: preparer(l) })), prets = vues.filter(({ l, x }) => !x.blocages.length && !exclus.has(l.cle) && etat.get(l.cle) !== 'ok');
  const final = (l: (typeof lots)[number], t: string) => (l.canal === 'sms' && o.session.sms_economique ? economiser(t) : t);
  const connecte = o.session.mode_envoi === 'connecte', faits = [...etat.values()].filter((x) => x === 'ok').length;
  async function un({ l, x }: (typeof vues)[number]) {
    if (!cles.current.has(l.cle)) cles.current.set(l.cle, crypto.randomUUID());
    const e = await envoyer({ ...l, texte: final(l, x.texte), objet: x.objet, cle: cles.current.get(l.cle)! }, true);
    setEtat((m) => new Map(m).set(l.cle, e ? texteErreur(e) : 'ok'));
  }
  async function tous() { setOccupe(true); setConfirme(false); for (const v of prets) await un(v); setOccupe(false); }
  const nom = quoi === 'candidat' ? 'SMS' : 'message', pl = prets.length > 1 && quoi !== 'candidat' ? 's' : '';
  return (
    <Boite titre={quoi === 'candidat' ? 'Relancer par SMS' : 'Relancer les prescripteurs'} fermer={fermer} large>
      <p>{connecte ? 'Relisez chaque message. Rien ne part avant votre confirmation.' : 'Ouvrez chaque message, envoyez-le, puis cochez « Envoyé ».'}</p>
      <ul className="lots">{vues.map(({ l, x }) => { const e = etat.get(l.cle), t = final(l, x.texte); return (
        <li key={l.cle}>
          <div className="lot-tete">{connecte && <input type="checkbox" aria-label={`Inclure ${x.nom}`} checked={!exclus.has(l.cle) && !x.blocages.length} disabled={x.blocages.length > 0 || !!e} onChange={() => setExclus((s) => { const n = new Set(s); if (!n.delete(l.cle)) n.add(l.cle); return n; })} />}
            <strong>{x.nom}</strong><span>{l.canal === 'sms' ? `${compterSms(t).sms} SMS facturé${compterSms(t).sms > 1 ? "s" : ""}` : `Mail${l.candidats.length > 1 ? `, ${l.candidats.length} personnes` : ''}`}</span>
            {e === 'ok' ? <Etiquette ton="vert" icone="ok">{o.test && connecte ? 'Envoi simulé' : 'Envoyé'}</Etiquette> : e ? <Etiquette ton="rouge" icone="alerte">{e}</Etiquette> : x.blocages.length ? <Etiquette ton="gris" icone="non">{x.blocages[0]}</Etiquette>
              : !connecte && <span className="rangee"><a className="bouton" href={l.canal === 'sms' ? lienSms(x.adresse, t) : lienMail(x.adresse, x.objet, t)}>Ouvrir</a><button onClick={() => un({ l, x })}>Envoyé</button></span>}</div>
          <p className="texte-message">{t}</p></li>); })}</ul>
      <footer>{faits > 0 && <span role="status">{faits} sur {vues.length} fait{faits > 1 ? 's' : ''}</span>}<button onClick={fermer}>{faits ? 'Terminer' : 'Fermer'}</button>
        {connecte && prets.length > 0 && (confirme ? <button className="principal" onClick={tous}>Confirmer l&apos;envoi</button> : <button className="principal" disabled={occupe} onClick={() => setConfirme(true)}>{occupe ? 'Envoi…' : `Envoyer ${prets.length} ${nom}${pl}`}</button>)}</footer>
    </Boite>);
}
