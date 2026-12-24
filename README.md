# Triptik Recrutement

Recrutement des candidats de chaque session, de l'import Tally au message de rentrée.

- [Guide d'une page](docs/guide-justine.pdf) · [Mise en ligne](docs/mise-en-ligne.md) · données fictives : `exemple-tally.csv`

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
| `npm run test:navigateur` | parcours complet, accessibilité. Demande `npm run build` et, pour les SMS, une heure entre 9h et 19h |
| `npm run test:sauvegarde` | sauvegarde et restauration. **Remet la base locale à zéro** |

## Repères

- `src/lib/relance.ts` : toutes les règles de relance, dans une fonction isolée.
- `src/lib/import.ts` : le tri des colonnes, exécuté dans le navigateur.
- `supabase/migrations` : tables, droits et actions. Toute écriture sur un candidat passe par une fonction de la base.
- `src/lib/messagerie` : l'interface des prestataires d'envoi.
