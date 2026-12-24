# Relier Google Agenda

Facultatif. Tant que les trois variables ci-dessous sont vides, le bouton « Google Agenda » n'apparaît pas.

## Ce que ça fait

- Chaque personne relie son propre compte, avec le bouton « Google Agenda » en bas du menu. Un agenda « Triptik » est créé dans son compte Google.
- **Justine** : ses rendez-vous de suivi (prénom, jour, heure) et les créneaux d'évaluation. **Les autres** : les créneaux d'évaluation, sans nom.
- Un changement dans Triptik arrive dans Google en quelques secondes. Un rendez-vous déplacé dans Google revient dans Triptik quand l'outil est ouvert : à l'ouverture, au retour sur la page, puis toutes les 5 minutes.
- Si le même rendez-vous a changé des deux côtés, Triptik gagne.
- Un rendez-vous supprimé dans Google n'est pas supprimé dans Triptik : l'outil demande.
- Les créneaux d'évaluation se changent seulement dans Triptik.
- Un rendez-vous créé directement dans Google n'est pas repris : il faut le créer dans Triptik.
- Les rendez-vous de plus de 30 jours sont retirés de Google.
- Personne n'est invité aux rendez-vous : Google n'envoie aucun message.

## Avant d'y mettre de vraies personnes

- [ ] Demander l'accord de la personne chargée de la protection des données : Google reçoit des prénoms et des dates de rendez-vous social.
- [ ] Compléter le courrier « Information sur vos données » : garder la phrase sur Google Agenda si le lien est utilisé, la retirer sinon.
- [ ] Vérifier que l'agenda « Triptik » n'est partagé avec personne.

## Préparer Google (une fois, environ 15 minutes)

À faire par une personne qui administre le Google Workspace de l'association, sur [console.cloud.google.com](https://console.cloud.google.com).

1. Créer un projet « Triptik » **dans l'organisation** de l'association. Aucune carte bancaire n'est nécessaire.
2. **API et services > Bibliothèque** : activer « Google Calendar API ».
3. **Google Auth Platform > Audience** : choisir **Interne**. Seuls les comptes de l'association pourront se relier, et Google ne demande pas de validation.
4. **Accès aux données** : ajouter ce seul droit : `https://www.googleapis.com/auth/calendar.app.created`. Il ouvre uniquement les agendas créés par Triptik.
5. **Clients > Créer un client**, type « Application Web ». Dans « URI de redirection autorisés », mettre :
   - `https://<adresse du site de test>/api/agenda/retour`
   - plus tard, un **autre client** pour la version réelle.

Si l'administrateur limite les applications tierces, il doit autoriser celle-ci dans la console d'administration : Sécurité > Contrôles des API.

## Les variables

À remplir directement dans Vercel, jamais dans un message. Redéployer ensuite.

| Variable | Où la trouver | Secrète |
|---|---|---|
| `GOOGLE_CLIENT_ID` | Google, le client créé à l'étape 5 | non |
| `GOOGLE_CLIENT_SECRET` | au même endroit | **oui** |
| `AGENDA_CLE` | à fabriquer avec la commande ci-dessous, différente pour le test et le réel | **oui** |

```bash
openssl rand -base64 32
```

Changer `AGENDA_CLE` coupe tous les liens : chacun devra relier son agenda de nouveau.

## Contrôler

- [ ] Relier un compte, créer un rendez-vous fictif : il apparaît dans l'agenda « Triptik ».
- [ ] Le déplacer dans Google, revenir dans Triptik : un bandeau l'annonce et propose de prévenir la personne.
- [ ] « Ne plus relier » : l'agenda « Triptik » disparaît de Google.

## Arrêter

Chacun peut cliquer sur « Ne plus relier ». Quand un compte est désactivé ou change de rôle dans Réglages, son agenda « Triptik » est effacé de Google. Si Google ne répond pas à ce moment, l'effacer à la main.
