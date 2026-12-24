-- Réglages de départ (session 4) et modèles de messages. Aucune donnée personnelle.
insert into public.modeles (cle, nom, ordre, objet, corps) values
  ('script_appel', 'Script d''appel', 1, 'Triptik, cours de français et de numérique', 'Bonjour, je suis {signataire}, d''Emmaüs Connect. C''est {prescripteur} qui m''a donné votre numéro. C''est pour des cours de français et de numérique. Vous cherchez des cours ? Vous êtes disponible le lundi, le mardi et le jeudi, du {date_debut} au {date_fin} ? Vous pouvez venir faire un test le {date_eval} à {heure_eval} ? Je vous envoie l''adresse par message.'),
  ('convocation', 'Convocation', 2, 'Votre rendez-vous Triptik', 'Bonjour {prenom}, voici votre rendez-vous pour le test de français et de numérique.
Date : {date_eval}
Heure : {heure_eval}
Durée : environ 2 heures
Adresse : Emmaüs Connect Triptik, {adresse}
Merci d''apporter votre titre de séjour.
C''est OK pour vous ? {signataire}'),
  ('sms_apres_appel', 'SMS après un appel sans réponse', 3, 'Triptik, cours de français et de numérique', 'Bonjour {prenom}, je suis {signataire}, d''Emmaüs Connect. Je vous ai appelé(e) pour les cours de français et de numérique. Vous pouvez me rappeler au {telephone_equipe} ou répondre à ce message ? Merci.'),
  ('relance', 'Relance SMS', 4, 'Triptik, cours de français et de numérique', 'Bonjour {prenom}, vous cherchez toujours des cours de français et de numérique ? Répondez OUI ou NON à ce message. Merci ! {signataire}, Emmaüs Connect'),
  ('rappel_evaluation', 'Rappel avant évaluation', 5, 'Votre rendez-vous Triptik', 'Bonjour {prenom}, petit rappel : votre rendez-vous est le {date_eval} à {heure_eval}, {adresse}. Merci d''apporter votre titre de séjour. C''est OK pour vous ? {signataire}'),
  ('integration', 'Intégration', 6, 'Votre inscription à Triptik', 'Bonjour {prenom}, bonne nouvelle : vous êtes accepté(e) à Triptik ! Les cours commencent le {date_debut}. Les cours sont le lundi, le mardi et le jeudi, de 9h30 à 12h30 et de 14h à 17h. Vous pouvez venir ? Merci de répondre OK. {signataire}'),
  ('liste_attente', 'Liste d''attente', 7, 'Votre inscription à Triptik', 'Bonjour {prenom}, vous êtes sur la liste d''attente pour Triptik. Nous vous écrivons dès que nous avons une réponse. {signataire}'),
  ('refus', 'Refus', 8, 'Votre inscription à Triptik', 'Bonjour {prenom}, merci d''être venu(e) au test. Nous ne pouvons pas vous proposer une place pour cette session. Nous en parlons avec {prescripteur} pour trouver une autre solution. {signataire}'),
  ('rentree', 'Rentrée', 9, 'Votre rentrée à Triptik', 'Bonjour {prenom}, la formation commence bientôt. Rendez-vous le {date_rentree} à {heure_rentree}, {adresse}. À bientôt ! {signataire}'),
  ('prescripteur_injoignable', 'Prescripteur : personne injoignable', 10, 'Triptik : nous cherchons à joindre {prenom} {nom}', 'Bonjour {prescripteur}, nous essayons de joindre {prenom} {nom}, que vous avez orienté(e) vers Triptik, sans réponse pour le moment. Pouvez-vous lui demander de regarder son téléphone et de nous répondre ? Merci pour votre aide. {signataire}'),
  ('prescripteur_relance_sms', 'Prescripteur : relance par SMS', 11, 'Triptik, cours de français et de numérique', 'Bonjour {prescripteur}, {signataire}, d''Emmaüs Connect (Triptik). Je n''arrive pas à joindre une personne que vous nous avez orientée. Je vous ai écrit par mail. Pouvez-vous me répondre ? Merci !'),
  ('prescripteur_relance_mail', 'Prescripteur : relance par mail', 12, 'Triptik : sans nouvelles de {prenom} {nom}', 'Bonjour {prescripteur}, je me permets de revenir vers vous au sujet de {prenom} {nom} : nous n''avons toujours pas pu échanger. Avez-vous un autre numéro, ou savez-vous si la formation l''intéresse encore ? Sans nouvelles, nous proposerons la place à une autre personne. Merci pour votre aide. {signataire}'),
  ('prescripteur_resultat', 'Prescripteur : résultat', 13, 'Triptik : résultat pour {prenom} {nom}', 'Bonjour {prescripteur}, merci d''avoir orienté {prenom} {nom} vers Triptik. Suite à l''évaluation : {resultat}. {date_convocation_si_integre} Je reste disponible pour en parler. {signataire}'),
  ('prescripteur_question', 'Prescripteur : point à préciser', 14, 'Triptik : une question sur {prenom} {nom}', 'Bonjour {prescripteur}, vous avez orienté {prenom} {nom} vers Triptik. J''ai besoin de préciser un point avec vous. Pouvez-vous me rappeler au {telephone_equipe} ou me répondre ? Merci pour votre aide. {signataire}'),
  ('prescripteur_groupe', 'Prescripteur : plusieurs personnes', 15, 'Triptik : personnes que nous cherchons à joindre', 'Bonjour {prescripteur}, nous essayons de joindre plusieurs personnes que vous avez orientées vers Triptik, sans réponse pour le moment :
{liste}
Pouvez-vous leur demander de regarder leur téléphone et de nous répondre ? Merci pour votre aide. {signataire}');

with s as (
  insert into public.sessions (nom, date_debut, date_fin, date_rentree, heure_rentree, adresse, signataire)
  values ('Session 4', '2027-03-01', '2027-04-22', '2027-03-01', '9h30', '42 rue du Maréchal Foch, Roubaix', 'Justine')
  returning id)
insert into public.creneaux (session_id, debut, places, a_verifier)
select s.id, (j::date + time '09:00') at time zone 'Europe/Paris', 8, true
from s, generate_series(date '2027-02-08', date '2027-02-19', interval '1 day') j
where extract(isodow from j) < 6;
