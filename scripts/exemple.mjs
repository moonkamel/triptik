// Fabrique exemple-tally.csv : 40 lignes entièrement inventées.
// Les numéros 06 39 98 xx xx et 01 99 00 xx xx sont réservés par l'Arcep à la fiction.
import { writeFileSync } from 'node:fs';
const E = ['Submission ID','Submitted at','Civilité','Nom','Prénom','Adresse postale','Code postal','Ville','Téléphone','Email','Date de naissance','Nationalité','Statut administratif','Cours OFII réalisés','Si autre, préciser','Merci de préciser',"Date d'arrivée en France",'La personne est',"Ajouter le document d'identité de la personne orientée",'Nom de la structure','Code postal de la structure','Ville de la structure','Nom du correspondant','Prénom du correspondant','Téléphone du correspondant','Email du correspondant','Le référent social est-il différent du correspondant ?','Nom du référent','Prénom du référent','Téléphone du référent','Email du référent',"Motifs et objectifs de l'orientation"];
const P = 'Amina Tesfay;Yonas Kidane;Mariam Diallo;Farid Ahmadi;Olena Bondar;Sekou Camara;Rahel Haile;Idris Noor;Fatou Sylla;Karim Rahimi;Lina Haddad;Moussa Traoré;Zahra Karimi;Samuel Okoye;Nour Khalil;Abdou Barry;Salma Osman;Tenzin Dorje;Aïcha Keita;Bilal Safi;Hiba Saleh;Ousmane Bah;Natia Beridze;Jamal Wardak;Awa Cissé;Emeka Obi;Shirin Azizi;Mamadou Sow;Kadi Touré;Hassan Ali;Ruta Tekle;Issa Koné;Maria Popescu;Diana Rojas;Omar Farah;Leïla Mansour;Adama Fofana'.split(';').map((x) => x.split(' '));
const S = [['CCAS Exemple Roubaix','59100','Roubaix','Lemaire','Claire','01 99 00 11 22','claire.lemaire@exemple.test'],['Association Le Pont Fictif','59800','Lille','Petit','Nadia','0639981201','nadia.petit@exemple.test'],['Foyer Exemple Tourcoing','59200','Tourcoing','Garnier','Paul','33639981202','paul.garnier@exemple.test'],['Mission Locale Imaginaire','59170','Croix','Roux','Inès','-','ines.roux@exemple.test']];
const N = ['Érythréenne','Soudanaise','Guinéenne','Afghane','Ukrainienne','Malienne','Syrienne','Somalienne'];
const V = ['ROUBAIX','roubaix','Lille','LILLE','Tourcoing','wattrelos','Croix'];
const tel = (i) => { const d = '6399800' + String(i).padStart(2, '0'); return [ '33' + d, d, ('0' + d).replace(/(\d\d)(?=\d)/g, '$1 '), '+33' + d ][i % 4]; };
const ligne = (i, o = {}) => {
  const [pr, nm] = P[i], s = S[i % 4];
  const l = { ID: 'ex' + String(i + 1).padStart(3, '0'), quand: `2027-01-${String(4 + (i % 9)).padStart(2, '0')} 10:${String(i).padStart(2, '0')}:00`, civ: i % 2 ? 'Monsieur' : 'Madame', nm, pr, ad: `${i + 1} rue Inventée`, cp: '59100', v: V[i % 7], tel: tel(i), mail: i % 3 ? `${pr}.${nm}@exemple.test`.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase() : '', nais: `${10 + (i % 18)}/0${1 + (i % 9)}/${1975 + (i % 28)}`, nat: N[i % 8], st: i % 5 ? 'Réfugié' : 'Protection subsidiaire', ofii: i % 2 ? 'Oui' : 'Non', autre: '', prec: '-', arr: '12/03/2024', est: 'Bénéficiaire du RSA', doc: `https://exemple.test/document-secret-${i}.pdf`, s, diff: 'Non', ref: ['', '', '', ''], mot: 'Apprendre le français pour travailler.', ...o };
  return [l.ID, l.quand, l.civ, l.nm, l.pr, l.ad, l.cp, l.v, l.tel, l.mail, l.nais, l.nat, l.st, l.ofii, l.autre, l.prec, l.arr, l.est, l.doc, ...l.s.slice(0, 7), l.diff, ...l.ref, l.mot];
};
const L = P.map((_, i) => ligne(i));
L[4] = ligne(4, { st: 'Bénéficiaire de la protection temporaire' });
L[7] = ligne(7, { nais: '14/06/2010' }); // mineur
L[9] = ligne(9, { st: 'Autre', autre: 'Carte en cours de renouvellement' });
L[12] = ligne(12, { diff: 'Oui', ref: ['Blondel', 'Marc', '06 39 98 12 10', 'marc.blondel@exemple.test'] });
L[13] = ligne(13, { mot: 'Objectifs :\n- parler au travail\n- utiliser un ordinateur ; écrire des mails\n"Très motivé"' });
L[15] = ligne(15, { tel: '01 99 00 33 44', mail: '-' }); // fixe, sans mail
L[17] = ligne(17, { tel: '-', mail: '' }); // injoignable directement
L[19] = ligne(19, { st: "Demandeur d'asile" });
L[21] = ligne(21, { st: '' });
L[22] = ligne(22, { tel: '01 99 00 55 66', mail: 'natia.beridze@exemple.test' }); // fixe avec mail
L[24] = ligne(24, { v: '-', mail: '-', civ: '' });
L[27] = ligne(27, { diff: 'Oui', ref: ['Dubois', 'Anne', '', 'anne.dubois@exemple.test'] });
L[32] = ligne(32, { nat: 'Roumaine' });
L[33] = ligne(33, { pr: '=HYPERLINK("http://exemple.test")', nm: 'Rojas' }); // formule à neutraliser
// Doublons : même personne (autre format), même téléphone et autre nom, même nom et autre téléphone.
L.push(ligne(0, { ID: 'ex038', tel: '+33 6 39 98 00 00', nm: 'TESFAY', pr: 'amina' }));
L.push(ligne(2, { ID: 'ex039', nm: 'Diallo', pr: 'Ibrahima' }));
L.push(ligne(5, { ID: 'ex040', tel: '06 39 98 00 77' }));
const q = (s) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
writeFileSync(new URL('../exemple-tally.csv', import.meta.url), '\ufeff' + [E, ...L].map((l) => l.map(q).join(',')).join('\n') + '\n');
console.log(L.length, 'lignes');
