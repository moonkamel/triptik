# Triptik

Deux espaces : **Recrutement**, de l'import Tally au message de rentrée, et **Suivi social**, pour accompagner les personnes intégrées et celles des sessions précédentes.

- [Guide du recrutement](docs/guide-justine.pdf) · [Guide du suivi social](docs/guide-suivi.pdf) · [Mise en ligne](docs/mise-en-ligne.md) · [Google Agenda](docs/google-agenda.md) · [Présentation illustrée](docs/presentation-triptik.pdf) (images : `npx playwright test --config tests/presentation.config.ts`, puis `node docs/presentation-triptik.mjs`) · données fictives : `exemple-tally.csv`

## Lancer en local (Docker et Node 22)

```bash
npm install
```

```bash
npx supabase start
```

Copier `.env.example` en `.env.local` et le remplir avec les valeurs affichées par `npx supabase status`. Puis créer les quatre comptes fictifs :

```bash
npm run comptes-test
```

```bash
npm run dev
```

## Vérifier

| Commande | Contenu |
|---|---|
| `npm test` | import, colonnes ignorées, téléphones, doublons, relances, messages |
| `npm run test:base` | droits de chaque compte, appels directs au serveur |
| `npm run test:navigateur` | parcours complets, nouvelle interface, accessibilité en clair et en sombre. Demande `npm run build` et, pour les SMS, une heure entre 9h et 19h |
| `npm run verifier-officiel` | compare les fiches, portails, contacts et CERFA du suivi social avec les sites officiels. Après relecture d'une nouvelle version : ajouter `-- --noter` |
| `npm run test:sauvegarde` | sauvegarde et restauration. **Remet la base locale à zéro** |

## Repères

- `src/lib/relance.ts` : toutes les règles de relance, dans une fonction isolée.
- `src/lib/import.ts` : le tri des colonnes, exécuté dans le navigateur.
- `supabase/migrations` : tables, droits et actions. Toute écriture sur un candidat passe par une fonction de la base.
- `src/lib/messagerie` : l'interface des prestataires d'envoi.
- `src/app/interface.css` : menu, barre, thème clair et sombre (il suit l'ordinateur).
- `src/lib/social/phrase.ts` : la compréhension des phrases de la barre, dans le navigateur, sans service extérieur.
- `src/lib/agenda` : lien avec Google Agenda. `accorder.ts` décide, sans réseau. `tests/google-simule.ts` remplace Google pendant les tests : mettre `GOOGLE_SIMULE=http://127.0.0.1:4010` et des valeurs fictives dans `.env.local`.
- `src/lib/social` : catalogue des démarches et des contacts, courriers, tâches du jour. `demande.ts` range les demandes et choisit leurs documents, `cerfa.ts` préremplit les formulaires (cases ou positions sur la page), `imprimer.ts` réunit lettre et formulaires dans un seul PDF. Tout se passe dans le navigateur.
- Lien de dépôt : `src/app/depot` est la page de la personne, sans compte. Le jeton est fabriqué dans le navigateur et reste après le « # » ; la base n'a que son empreinte. `src/lib/social/coffre.ts` chiffre chaque papier avec `DOCUMENTS_CLE`. Effacement après 90 jours, par la base, chaque nuit.
- Scanner : `src/lib/scanner.ts` remet les photos à plat dans le téléphone, sans service extérieur. Il trouve la feuille, suit ses bords courbes, redresse les lignes et efface les ombres. `tests/photos` contient des photos dessinées par ordinateur, avec la position vraie de chaque point.
- Suivi social : seul le rôle « accompagnement » lit les dossiers, et la base l'impose. L'administrateur n'a que des nombres.
