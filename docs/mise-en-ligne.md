# Mise en ligne

Deux environnements séparés : **test** (données fictives) et **réel**. Chacun a son projet Supabase et son projet Vercel. Commencer par le test. **Le réel ne s'ouvre qu'avec l'accord de Tarik.**

## 1. Avant de commencer

- [x] Version de **test** installée le 25 décembre 2026 : projets « triptik » sur Supabase (Paris) et Vercel. Tables, bandeau de test et variables publiques en place, accès réservé au compte Vercel. Le site ne se met pas à jour tout seul : chaque nouvelle version se lance à la main.
- [ ] Pour le réel, créer deux autres projets. Supabase limite les projets gratuits actifs par personne : prévoir une organisation payante pour le réel.
- [ ] Pour le réel, choisir Supabase **Pro** : sauvegarde quotidienne, pas de mise en pause, déconnexion d'inactivité appliquée aussi par le serveur.
- [ ] Pour le réel, vérifier l'offre Vercel : Hobby est réservé à un usage personnel et non commercial. Prévoir Pro, ou un autre hébergement européen.
- [ ] Faire valider le traitement par la personne chargée de la protection des données : durée de conservation, information des candidats, contrats de sous-traitance avec Supabase et Vercel.
- [ ] Vérifier les prix du moment sur les sites officiels.

## 2. La base (à faire pour chaque environnement)

1. Créer un projet Supabase, région **Paris (eu-west-3)**.
2. Relier puis envoyer les tables :

```bash
npx supabase login
```

```bash
npx supabase link --project-ref <référence du projet>
```

```bash
npx supabase db push
```

3. Dans **Authentication**, reprendre les réglages de `supabase/config.jsonc` :
   - inscriptions libres **désactivées** ;
   - mot de passe de 12 caractères au minimum ;
   - double authentification par application (TOTP) activée ;
   - durée du jeton : 1800 secondes ;
   - en Pro : « Inactivity timeout » à 30 minutes.
4. **Projet de test seulement**, dans l'éditeur SQL : `update public.environnement set type = 'test';`
   Ne jamais lancer cette ligne sur le réel : elle affiche le bandeau de test et permet d'avancer la date.

## 3. Le site

1. Importer le dépôt dans Vercel. La région Paris (`cdg1`) est déjà dans `vercel.json`.
2. Ne pas activer Web Analytics ni Speed Insights : aucun traceur.
3. Remplir les variables d'environnement, directement dans Vercel, jamais dans un message :

| Variable | Où la trouver | Secrète |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase, réglages du projet | non |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase, API Keys, « publishable » | non |
| `SUPABASE_SECRET_KEY` | Supabase, API Keys, « secret » | **oui** |
| `MESSAGERIE_SECRET` | une longue suite au hasard, à inventer | **oui** |
| `MESSAGERIE_FOURNISSEUR` | `simulateur` | non |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `AGENDA_CLE` | facultatif, voir [Google Agenda](google-agenda.md) | les deux dernières : **oui** |
| `DOCUMENTS_CLE` | 32 octets au hasard, avec la commande `openssl rand -base64 32`, ou dans l'éditeur SQL de Supabase : `select encode(extensions.gen_random_bytes(32), 'base64');`. Vide : le lien de dépôt est éteint | **oui** |

4. Déployer.

## 4. Le premier compte

**Sans terminal** : dans Supabase, Authentication > Users > Add user, créer le compte avec un mail et un mot de passe de 12 caractères au moins. Puis, dans l'éditeur SQL, avec le bon mail : `insert into public.profils (id, prenom, role) select id, 'Tarik', 'admin' from auth.users where email = '<mail>';`. La double authentification se configure à la première connexion.

**Ou avec un terminal** :

Créer un fichier `.env.reel` (déjà ignoré par Git) avec les trois variables Supabase, puis :

```bash
node --env-file=.env.reel scripts/premier-admin.mjs Tarik <mail> https://<adresse du site>
```

Ouvrir le lien affiché, configurer le téléphone, choisir un mot de passe. Supprimer ensuite `.env.reel`. Les trois autres comptes se créent dans **Réglages > Comptes**, chacun avec un lien à transmettre en privé.

**Entrer sans code du téléphone, sur le test seulement** : `update public.environnement set sans_code = true;`. Pour remettre le code : `false`. La base refuse ce réglage sur la version réelle.

## 5. Contrôles après la mise en ligne

- [ ] Le bandeau jaune « Version de test » est visible sur le test, absent sur le réel.
- [ ] Un compte sans double authentification ne voit rien.
- [ ] Hélène et Ryad n'ont accès qu'aux évaluations et au comité.
- [ ] Sur le test : importer `exemple-tally.csv` et dérouler un candidat.
- [ ] Ouvrir un SMS prérempli depuis l'ordinateur et le téléphone de Justine.
- [ ] Réglages : téléphone de l'équipe renseigné, places par créneau vérifiées.

## 6. Sauvegarde et restauration

- **Chaque jour** : automatique avec Supabase Pro. Vérifier la date de la dernière dans Database > Backups.
- **Copie chiffrée en plus** (demande Docker et openssl). `DATABASE_URL` est la connexion « Session pooler » ; `CLE_SAUVEGARDE` est une phrase longue, à garder dans un gestionnaire de mots de passe. Sans elle, la copie est perdue.

```bash
scripts/sauvegarde.sh
```

- **Restaurer** : créer un projet neuf, refaire l'étape 2, puis :

```bash
scripts/restaurer.sh <fichier>
```

Le script refuse une base qui n'est pas vide. Si les codes de téléphone sont refusés sur le nouveau projet, supprimer les facteurs dans Supabase (Authentication > Users) : chacun reconfigure son téléphone.

- Les copies contiennent des données personnelles. **Après la suppression de fin de session, supprimer aussi les copies chiffrées.** Celles de Supabase s'effacent seules après quelques jours.

## 7. Envoi connecté, plus tard

Le mode manuel suffit pour démarrer. Pour l'envoi connecté : choisir le prestataire, obtenir par écrit la confirmation de l'hébergement dans l'Union européenne, écrire un fichier voisin de `src/lib/messagerie/simulateur.ts`, le déclarer dans `index.ts`, puis changer `MESSAGERIE_FOURNISSEUR`. Tant que ce n'est pas fait, la version réelle refuse le mode connecté. Un vrai prestataire est aussi refusé en environnement de test.

## 8. Suivi social : avant d'y mettre une vraie personne

Le suivi est construit et testé avec des données fictives. Avec de vraies personnes, il touche à des situations sensibles : ressources, logement, séjour. À faire d'abord :

- [ ] Faire valider le suivi par la personne chargée de la protection des données. Elle dira si une **analyse d'impact** (AIPD) est nécessaire : c'est probable pour un accompagnement social.
- [ ] Compléter le courrier « Information sur vos données » avec le contact protection des données, puis le remettre à chaque personne avant d'ouvrir son dossier.
- [ ] Garder la santé hors de l'outil. Les données de santé d'un suivi social demandent un hébergeur certifié (HDS), et rien ne prouve que Supabase et Vercel le soient pour cet usage. La MDPH et l'aide médicale de l'État sont donc de simples guides : la base refuse de les rattacher à quelqu'un.
- [ ] Vérifier si l'association est habilitée **Aidants Connect**. Sans habilitation, la personne se connecte elle-même, à côté de Justine.
- [ ] Vérifier que l'offre Vercel laisse le site joindre `www.formulaires.service-public.gouv.fr`, d'où viennent les CERFA.

- [ ] **Lien de dépôt des papiers.** Le stockage est validé avec Emmaüs Connect. Reste à garder une trace écrite de cet accord, à compléter l'analyse d'impact et à remettre la nouvelle version du courrier « Information sur vos données ».
- [ ] Garder `DOCUMENTS_CLE` dans un gestionnaire de mots de passe. Sans elle, les papiers reçus sont illisibles. La changer rend illisibles ceux déjà reçus. Utiliser une clé différente pour le test et pour le réel.
- [ ] Vérifier dans Supabase que l'effacement de nuit tourne : Integrations > Cron, tâche `depot-menage`.
- [ ] Surveiller la place : une photo pèse souvent moins de 1 Mo, un PDF jusqu'à 4 Mo.

À savoir :

- Les dossiers se gardent au plus 2 ans après le dernier contact. L'outil le rappelle, mais c'est Justine qui supprime.
- La suppression de fin de session du recrutement **ne supprime pas** les dossiers de suivi.
- Un administrateur gère les comptes. Il pourrait donc se donner le rôle « accompagnement » et lire les dossiers : ce changement resterait visible dans le journal. La personne qui a accès au projet Supabase peut aussi tout lire. Limiter ces accès.
- Les copies de sauvegarde contiennent aussi les dossiers de suivi, et les papiers reçus sous forme chiffrée. Un papier effacé reste dans les copies jusqu'à leur suppression.
- Les papiers déposés ne passent pas par un antivirus. Les photos sont refaites dans le téléphone, mais un PDF arrive tel quel.
- Tous les trois mois : bouton « Vérifier les versions » dans Documents, et `npm run verifier-officiel` pour les fiches et contacts.
