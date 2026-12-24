// Compare le catalogue aux sites officiels : fiches, portails, contacts et CERFA. « --noter » enregistre les CERFA relus.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import empreintes from '../src/lib/social/empreintes.json' with { type: 'json' };
import { CERFA, CONTACTS, DEMARCHES, lienCerfa, lienFiche, PORTAILS } from '../src/lib/social/catalogue.ts';

const noter = process.argv.includes('--noter'), soucis: string[] = [], nouvelles: Record<string, string> = {};
async function lire(url: string) { for (let i = 0; ; i++) try { const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) }); if (r.status >= 500 && i < 2) continue; return r; } catch (e) { if (i >= 2) throw e; } }
const net = (s: string) => s.replace(/&#39;|’/g, "'").replace(/&amp;/g, '&').replace(/&eacute;/g, 'é');
const taches: [string, () => Promise<string | null>][] = [];
const fiches = new Set(DEMARCHES.flatMap((d) => [d.fiche, ...(d.fiches ?? []).map((f) => f.id)]));
for (const id of fiches) taches.push([`fiche ${id}`, async () => { const r = await lire(lienFiche(id)); return r.ok && /<title>(?!Erreur)/.test(await r.text()) ? null : `réponse ${r.status}`; }]);
for (const [k, p] of Object.entries(PORTAILS)) if (p.source !== 'annuaire') taches.push([`portail ${k}`, async () => net(await (await lire(lienFiche(p.source))).text()).includes(p.url) ? null : `lien absent de la page ${p.source}`]);
for (const [k, c] of Object.entries(CONTACTS)) taches.push([`contact ${k}`, async () => {
  const id = c.annuaire.split('/').pop(), r = await lire(`https://api-lannuaire.service-public.gouv.fr/api/explore/v2.1/catalog/datasets/api-lannuaire-administration/records?limit=1&where=id%3D%22${id}%22`), x = (await r.json()).results?.[0];
  if (!x) return 'absent de l’annuaire';
  const t = JSON.stringify(x).replace(/\D/g, ''), chiffres = c.telephone.replace(/\D/g, '');
  return t.includes(chiffres) || t.includes(chiffres.slice(1)) ? null : 'téléphone différent';
}]);
for (const n of Object.keys(CERFA)) taches.push([`cerfa ${n}`, async () => {
  const b = Buffer.from(await (await lire(lienCerfa(n))).arrayBuffer());
  if (b.subarray(0, 5).toString() !== '%PDF-') return 'plus de PDF à cette adresse';
  const e = createHash('sha256').update(b).digest('hex').slice(0, 16); nouvelles[n] = e;
  return noter || (empreintes as Record<string, string>)[n] === e ? null : 'NOUVELLE VERSION : relire le formulaire, puis relancer avec --noter';
}]);
let i = 0; await Promise.all(Array.from({ length: 6 }, async () => { while (i < taches.length) { const [nom, f] = taches[i++]; try { const s = await f(); if (s) soucis.push(`${nom} : ${s}`); } catch (e) { soucis.push(`${nom} : injoignable (${(e as Error).name})`); } } }));
if (noter) writeFileSync('src/lib/social/empreintes.json', JSON.stringify(nouvelles, null, 1) + '\n');
console.log(`${taches.length} contrôles, ${soucis.length} à voir`); soucis.forEach((s) => console.log('- ' + s)); process.exitCode = soucis.length ? 1 : 0;
