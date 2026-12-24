-- Toutes les écritures sur les candidats. Chaque fonction vérifie le rôle,
-- la version (deux collègues en même temps) et la clé (double clic).
-- Les erreurs sont des codes sans aucune donnée personnelle.

create function public.maintenant() returns timestamptz
language sql stable security definer set search_path = '' as $$
  select now() + (select decalage from public.environnement where id = 1)
$$;

create function public.regler_horloge(p_jours int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not prive.est_equipe() then raise exception 'INTERDIT' using errcode = '42501'; end if;
  update public.environnement set decalage = make_interval(days => p_jours) where id = 1 and type = 'test';
  if not found then raise exception 'INTERDIT' using errcode = '42501'; end if;
end $$;

create function prive.exiger_contacts() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not prive.gere_contacts() then raise exception 'INTERDIT' using errcode = '42501'; end if;
end $$;

-- Verrouille la fiche et contrôle sa version.
create function prive.prendre(p_id uuid, p_version int) returns public.candidats
language plpgsql security definer set search_path = '' as $$
declare c public.candidats;
begin
  select * into c from public.candidats where id = p_id for update;
  if not found then raise exception 'INTROUVABLE'; end if;
  if c.version <> p_version then raise exception 'CONFLIT'; end if;
  return c;
end $$;

create function prive.places_restantes(p_creneau uuid, p_sauf uuid) returns int
language sql stable security definer set search_path = '' as $$
  select c.places - (select count(*)::int from public.candidats k
    where k.creneau_id = c.id and k.id <> p_sauf and k.etape in ('convoque', 'convocation_confirmee', 'evalue'))
  from public.creneaux c where c.id = p_creneau
$$;

create function prive.fiche(p_id uuid, p_journal bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'candidat', (select to_jsonb(c) from public.candidats c where c.id = p_id),
    'contacts', coalesce((select jsonb_agg(to_jsonb(k)) from public.contacts k where k.candidat_id = p_id), '[]'),
    'journal', p_journal)
$$;

create function prive.ecrire_salesforce(c public.candidats, p_journal bigint, p_reponse text) returns void
language sql security definer set search_path = '' as $$
  insert into public.salesforce_lignes (session_id, candidat_id, journal_id, date_evaluation, statut_piste, reponse, cree_le)
  values (c.session_id, c.id, p_journal, (select debut from public.creneaux where id = c.creneau_id),
    case when c.etape = 'sorti' then 'KO abandon' else 'contacté' end, p_reponse, public.maintenant())
$$;

create function prive.exiger_creneau(c public.candidats, p_creneau uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.creneaux where id = p_creneau and session_id = c.session_id for update;
  if not found then raise exception 'CRENEAU_INCONNU'; end if;
  if prive.places_restantes(p_creneau, c.id) <= 0 then raise exception 'CRENEAU_COMPLET'; end if;
end $$;

-- Une action sur une fiche : appel, reponse, rappel, creneau, etape,
-- ne_plus_contacter, verifie, responsable, coordonnees, note.
create function public.agir(p_candidat uuid, p_version int, p_action text, p jsonb, p_cle uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c public.candidats; n public.candidats;
  j bigint; r text := p ->> 'resultat'; sf text; detail text := ''; libelle text;
  k_canal text; k_sens text := 'sortant'; k_cible text := 'candidat'; k_res text; k_note text := '';
  k_presc uuid; heure timestamptz := public.maintenant();
begin
  perform prive.exiger_contacts();
  select id into j from public.journal where cle = p_cle and candidat_id = p_candidat;
  if found then return prive.fiche(p_candidat, j); end if;
  c := prive.prendre(p_candidat, p_version);
  n := c;

  if p_action = 'appel' then
    libelle := 'Appel'; k_canal := 'appel'; k_res := r;
    n.rappel_le := null;
    n.reponses := coalesce(p -> 'reponses', c.reponses);
    n.note := left(coalesce(p ->> 'note', c.note), 1000);
    case r
      when 'disponible' then
        detail := 'Disponible';
        perform prive.exiger_creneau(c, (p ->> 'creneau_id')::uuid);
        n.creneau_id := (p ->> 'creneau_id')::uuid; n.creneau_choisi_le := heure;
        n.etape := 'convoque'; sf := 'Disponible, convoqué(e) à l''évaluation';
      when 'confirme' then
        if c.etape not in ('convoque', 'convocation_confirmee') then raise exception 'ACTION_IMPOSSIBLE'; end if;
        detail := 'Rendez-vous confirmé'; n.etape := 'convocation_confirmee'; sf := 'Rendez-vous confirmé';
      when 'a_rappeler' then
        detail := 'À rappeler'; n.rappel_le := (p ->> 'rappel_le')::timestamptz;
        if n.rappel_le is null then raise exception 'DATE_MANQUANTE'; end if;
        if c.etape in ('a_appeler', 'attente_prescripteur') then n.etape := 'a_rappeler'; end if;
        sf := 'À rappeler';
      when 'ne_repond_pas' then
        detail := 'Ne répond pas';
        if c.etape = 'a_appeler' then n.etape := 'a_rappeler'; sf := 'Appel sans réponse'; end if;
      when 'pas_interesse' then
        detail := 'Pas intéressé ou indisponible'; n.etape := 'sorti';
        n.motif_sortie := coalesce(p ->> 'motif', 'Candidat plus intéressé'); sf := n.motif_sortie;
      when 'prescripteur' then
        detail := 'Voir avec le prescripteur'; n.etape := 'attente_prescripteur'; sf := 'Point à voir avec le prescripteur';
      when 'annonce' then
        if c.etape not in ('integre', 'liste_attente', 'sorti') then raise exception 'ACTION_IMPOSSIBLE'; end if;
        detail := 'Résultat annoncé par téléphone';
      else raise exception 'ACTION_INCONNUE';
    end case;

  elsif p_action = 'appel_prescripteur' then
    libelle := 'Appel au prescripteur'; k_canal := 'appel'; k_cible := 'prescripteur';
    k_presc := c.prescripteur_id;
    if r not in ('a_repondu', 'ne_repond_pas') then raise exception 'ACTION_INCONNUE'; end if;
    k_res := r; k_note := left(coalesce(p ->> 'note', ''), 1000);
    detail := case r when 'a_repondu' then 'A répondu' else 'Ne répond pas' end;
    if r = 'a_repondu' and c.etape = 'attente_prescripteur' then n.etape := 'a_rappeler'; end if;

  elsif p_action = 'reponse' then
    k_sens := 'entrant'; k_cible := p ->> 'de'; k_canal := coalesce(p ->> 'canal', 'autre');
    k_res := p ->> 'contenu'; k_note := left(coalesce(p ->> 'note', ''), 1000);
    if k_cible not in ('candidat', 'prescripteur') or k_res not in ('oui', 'non', 'autre') then raise exception 'ACTION_INCONNUE'; end if;
    libelle := case k_cible when 'candidat' then 'Réponse du candidat' else 'Réponse du prescripteur' end;
    detail := case k_res when 'oui' then 'Oui' when 'non' then 'Non' else 'Autre réponse' end;
    if k_cible = 'candidat' then
      n.rappel_le := null;
      if k_res = 'oui' and c.etape = 'convoque' then
        n.etape := 'convocation_confirmee'; sf := 'Rendez-vous confirmé';
      elsif k_res = 'non' and c.etape = 'convocation_confirmee' then
        n.etape := 'convoque'; sf := 'Rendez-vous refusé';
      end if;
    else
      k_presc := c.prescripteur_id;
      if c.etape = 'attente_prescripteur' then n.etape := 'a_rappeler'; end if;
    end if;

  elsif p_action = 'rappel' then
    libelle := 'Date de rappel'; n.rappel_le := (p ->> 'rappel_le')::timestamptz;
    detail := case when n.rappel_le is null then 'Retirée' else 'Choisie' end;

  elsif p_action = 'creneau' then
    libelle := 'Rendez-vous d''évaluation'; detail := 'Date choisie';
    if c.etape not in ('a_appeler', 'a_rappeler', 'attente_prescripteur', 'convoque', 'convocation_confirmee') then raise exception 'ACTION_IMPOSSIBLE'; end if;
    perform prive.exiger_creneau(c, (p ->> 'creneau_id')::uuid);
    n.creneau_id := (p ->> 'creneau_id')::uuid; n.creneau_choisi_le := heure; n.rappel_le := null;
    n.etape := 'convoque'; sf := 'Convoqué(e) à l''évaluation';

  elsif p_action = 'etape' then
    libelle := 'Étape';
    n.etape := (p ->> 'etape')::public.etape;
    -- Évalué, Intégré et Liste d'attente passent par l'évaluation et le comité.
    if n.etape not in ('a_appeler', 'a_rappeler', 'attente_prescripteur', 'convocation_confirmee', 'sorti') then raise exception 'ACTION_IMPOSSIBLE'; end if;
    if n.etape = 'convocation_confirmee' and c.etape <> 'convoque' then raise exception 'ACTION_IMPOSSIBLE'; end if;
    n.motif_sortie := case when n.etape = 'sorti' then p ->> 'motif' end;
    if n.etape = 'sorti' and n.motif_sortie is null then raise exception 'MOTIF_MANQUANT'; end if;
    if n.etape = 'sorti' then n.rappel_le := null; end if;
    if n.etape in ('a_appeler', 'a_rappeler', 'attente_prescripteur') then n.creneau_id := null; n.creneau_choisi_le := null; end if;
    detail := case n.etape when 'sorti' then 'Sorti : ' || n.motif_sortie when 'a_appeler' then 'À appeler' when 'a_rappeler' then 'À rappeler'
      when 'attente_prescripteur' then 'Attente prescripteur' else 'Convocation confirmée' end;
    sf := case when n.etape = 'sorti' then n.motif_sortie else detail end;

  elsif p_action = 'ne_plus_contacter' then
    libelle := 'Ne plus contacter';
    n.ne_plus_contacter := (p ->> 'valeur')::boolean;
    if n.ne_plus_contacter then
      detail := 'Tous les messages sont bloqués';
      n.rappel_le := null;
      if c.etape <> 'sorti' then
        n.etape := 'sorti'; n.motif_sortie := coalesce(p ->> 'motif', 'Candidat plus intéressé'); sf := n.motif_sortie;
      end if;
    else detail := 'Messages de nouveau possibles'; end if;

  elsif p_action = 'verifie' then
    libelle := 'Informations vérifiées'; n.verifie := (p ->> 'valeur')::boolean;
    detail := case when n.verifie then 'Vérifié' else 'À vérifier' end;
  elsif p_action = 'responsable' then
    libelle := 'Personne en charge'; n.responsable_id := (p ->> 'id')::uuid;
  elsif p_action = 'coordonnees' then
    libelle := 'Coordonnées corrigées';
    n.telephone := coalesce(p ->> 'telephone', c.telephone); n.email := coalesce(p ->> 'email', c.email);
    if n.telephone <> '' and n.telephone !~ '^\+[1-9][0-9]{6,14}$' then raise exception 'TELEPHONE_INVALIDE'; end if;
    if length(n.email) > 200 then raise exception 'DONNEE_REFUSEE'; end if;
  elsif p_action = 'note' then
    libelle := 'Note'; n.note := left(coalesce(p ->> 'note', ''), 1000);
  else
    raise exception 'ACTION_INCONNUE';
  end if;

  update public.candidats set etape = n.etape, motif_sortie = n.motif_sortie, rappel_le = n.rappel_le,
    ne_plus_contacter = n.ne_plus_contacter, creneau_id = n.creneau_id, creneau_choisi_le = n.creneau_choisi_le,
    responsable_id = n.responsable_id, reponses = n.reponses, note = n.note, verifie = n.verifie,
    telephone = n.telephone, email = n.email, version = c.version + 1, maj_par = auth.uid()
  where id = c.id returning * into n;

  insert into public.journal (session_id, candidat_id, par, quand, action, detail, cle, avant, version_apres, annulable)
  values (c.session_id, c.id, auth.uid(), heure, libelle, detail, p_cle, to_jsonb(c), n.version, true) returning id into j;

  if k_canal is not null then
    insert into public.contacts (session_id, candidat_id, prescripteur_id, journal_id, cible, sens, canal, resultat, note, quand, par)
    values (c.session_id, c.id, k_presc, j, k_cible, k_sens, k_canal, k_res, k_note, heure, auth.uid());
  end if;
  if sf is not null then perform prive.ecrire_salesforce(n, j, sf); end if;
  return prive.fiche(c.id, j);
end $$;

-- Enregistre un message (envoyé à la main, ou sur le point de partir).
-- Un mail groupé à un prescripteur concerne plusieurs candidats.
create function public.enregistrer_message(p_candidats jsonb, p_cible text, p_prescripteur uuid, p_canal text,
  p_modele text, p_texte text, p_cle uuid, p_connecte boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  e jsonb; c public.candidats; j bigint; i int := 0; res jsonb := '[]'; cle_i uuid; tel text;
  heure timestamptz := public.maintenant(); deja boolean := false;
begin
  perform prive.exiger_contacts();
  if p_cible not in ('candidat', 'prescripteur') or p_canal not in ('sms', 'mail', 'whatsapp') then raise exception 'ACTION_INCONNUE'; end if;
  if jsonb_array_length(p_candidats) < 1 or (p_cible = 'candidat' and jsonb_array_length(p_candidats) > 1) then raise exception 'ACTION_INCONNUE'; end if;
  if coalesce(trim(p_texte), '') = '' or length(p_texte) > 5000 then raise exception 'MESSAGE_VIDE'; end if;
  -- Deux clics simultanés : le second attend ici, puis retrouve la clé.
  perform pg_advisory_xact_lock(hashtextextended(p_cle::text, 0));
  for e in select value from jsonb_array_elements(p_candidats) order by value ->> 'id' loop
    cle_i := md5(p_cle::text || (e ->> 'id'))::uuid;
    select id into j from public.journal where cle = cle_i;
    if found then deja := true; res := res || prive.fiche((e ->> 'id')::uuid, j); continue; end if;
    c := prive.prendre((e ->> 'id')::uuid, (e ->> 'version')::int);
    if c.ne_plus_contacter then raise exception 'NE_PLUS_CONTACTER'; end if;
    if p_cible = 'prescripteur' and p_prescripteur is distinct from c.prescripteur_id and p_prescripteur is distinct from c.referent_id
      then raise exception 'ACTION_IMPOSSIBLE'; end if;
    tel := case when p_cible = 'candidat' then c.telephone else (select telephone from public.prescripteurs where id = p_prescripteur) end;
    if p_canal in ('sms', 'whatsapp') and (coalesce(tel, '') = '' or tel ~ '^\+33[^67]') then raise exception 'PAS_DE_MOBILE'; end if;
    update public.candidats set version = version + 1, maj_par = auth.uid(),
      -- Écrire suffit à dire qu'un premier contact a eu lieu.
      etape = case when etape = 'a_appeler' and p_cible = 'candidat' then 'a_rappeler'::public.etape else etape end
      where id = c.id;
    insert into public.journal (session_id, candidat_id, par, quand, action, detail, cle, avant, version_apres, annulable)
    values (c.session_id, c.id, auth.uid(), heure,
      case p_canal when 'sms' then 'SMS' when 'mail' then 'Mail' else 'WhatsApp' end || case p_cible when 'prescripteur' then ' au prescripteur' else '' end,
      coalesce((select nom from public.modeles where cle = p_modele), ''), cle_i, to_jsonb(c), c.version + 1, not p_connecte) returning id into j;
    insert into public.contacts (session_id, candidat_id, prescripteur_id, journal_id, cible, canal, modele, texte, statut_envoi, quand, par)
    values (c.session_id, c.id, case when p_cible = 'prescripteur' then p_prescripteur end, j, p_cible, p_canal, p_modele, p_texte,
      case when p_connecte then 'en_cours' end, heure, auth.uid());
    res := res || prive.fiche(c.id, j);
  end loop;
  return jsonb_build_object('fiches', res, 'deja', deja);
end $$;

-- Annule la dernière action d'une fiche.
create function public.annuler(p_journal bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.journal; c public.candidats; a public.candidats; v int;
begin
  perform prive.exiger_contacts();
  select * into l from public.journal where id = p_journal for update;
  if not found or not l.annulable or l.annule_le is not null or l.candidat_id is null then raise exception 'NON_ANNULABLE'; end if;
  select * into c from public.candidats where id = l.candidat_id for update;
  if c.version <> l.version_apres then raise exception 'CONFLIT'; end if;
  a := jsonb_populate_record(null::public.candidats, l.avant);
  if a.creneau_id is not null and a.creneau_id is distinct from c.creneau_id then perform prive.exiger_creneau(c, a.creneau_id); end if;
  update public.candidats set etape = a.etape, motif_sortie = a.motif_sortie, rappel_le = a.rappel_le,
    ne_plus_contacter = a.ne_plus_contacter, creneau_id = a.creneau_id, creneau_choisi_le = a.creneau_choisi_le,
    responsable_id = a.responsable_id, reponses = a.reponses, note = a.note, verifie = a.verifie,
    telephone = a.telephone, email = a.email, version = c.version + 1, maj_par = auth.uid() where id = c.id returning version into v;
  update public.evaluations set decision_validee_le = null where candidat_id = c.id and l.action = 'Décision du comité';
  update public.evaluations e set presence = l.avant -> 'evaluation' ->> 'presence', version = version + 1
    where candidat_id = c.id and l.action = 'Évaluation' and l.avant ? 'evaluation';
  update public.contacts set annule_le = public.maintenant() where journal_id = l.id;
  if exists (select 1 from public.salesforce_lignes where journal_id = l.id and fait_le is not null) then
    select * into c from public.candidats where id = c.id;
    perform prive.ecrire_salesforce(c, null, 'Annulation : dernière ligne à corriger');
  end if;
  delete from public.salesforce_lignes where journal_id = l.id and fait_le is null;
  update public.journal set annule_le = public.maintenant() where id = l.id;
  -- L'action d'avant redevient annulable : on recale sa version.
  update public.journal set version_apres = v where id = (select max(id) from public.journal
    where candidat_id = c.id and id < l.id and annule_le is null and version_apres = (l.avant ->> 'version')::int);
  return prive.fiche(c.id, null);
end $$;

-- Candidats convoqués, sans téléphone ni échange : pour Hélène et Ryad.
create function public.candidats_convoques() returns table (
  id uuid, prenom text, nom text, etape public.etape, creneau_id uuid, verifie boolean, version int, motif_sortie text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not prive.est_equipe() then raise exception 'INTERDIT' using errcode = '42501'; end if;
  return query select c.id, c.prenom, c.nom, c.etape, c.creneau_id, c.verifie, c.version, null::text
  from public.candidats c join public.sessions s on s.id = c.session_id and s.active
  where c.etape in ('convoque', 'convocation_confirmee', 'evalue', 'integre', 'liste_attente')
     or exists (select 1 from public.evaluations e where e.candidat_id = c.id and e.presence = 'present');
end $$;

create function public.enregistrer_evaluation(p_candidat uuid, p_version int, p jsonb, p_cle uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.candidats; e public.evaluations; avant public.evaluations; j bigint; nouvelle_presence text := p ->> 'presence'; change boolean;
begin
  if not prive.est_equipe() then raise exception 'INTERDIT' using errcode = '42501'; end if;
  if exists (select 1 from public.journal where cle = p_cle) then
    select * into e from public.evaluations where candidat_id = p_candidat; return to_jsonb(e);
  end if;
  select * into c from public.candidats where id = p_candidat for update;
  if not found or c.etape not in ('convoque', 'convocation_confirmee', 'evalue') then raise exception 'ACTION_IMPOSSIBLE'; end if;
  insert into public.evaluations (candidat_id, session_id) values (c.id, c.session_id) on conflict do nothing;
  select * into avant from public.evaluations where candidat_id = c.id for update;
  if avant.version <> p_version then raise exception 'CONFLIT'; end if;
  if avant.decision_validee_le is not null then raise exception 'ACTION_IMPOSSIBLE'; end if;
  update public.evaluations set presence = nouvelle_presence,
    fr_po = p ->> 'fr_po', fr_co = p ->> 'fr_co', fr_pe = p ->> 'fr_pe', fr_ce = p ->> 'fr_ce',
    num_smartphone = p ->> 'num_smartphone', num_ordinateur = p ->> 'num_ordinateur',
    commentaire = left(coalesce(p ->> 'commentaire', ''), 1000), version = version + 1, maj_par = auth.uid()
    where candidat_id = c.id returning * into e;
  change := avant.presence is distinct from nouvelle_presence;
  if change then
    update public.candidats set version = version + 1, maj_par = auth.uid(), rappel_le = null,
      etape = case nouvelle_presence when 'present' then 'evalue'::public.etape when 'absent' then 'a_rappeler'::public.etape
        else 'convocation_confirmee'::public.etape end,
      creneau_id = case when nouvelle_presence = 'absent' then null else creneau_id end where id = c.id;
  end if;
  insert into public.journal (session_id, candidat_id, par, quand, action, detail, cle, avant, version_apres, annulable)
  values (c.session_id, c.id, auth.uid(), public.maintenant(), 'Évaluation',
    case when not change then 'Niveaux' when nouvelle_presence = 'present' then 'Présent(e)' when nouvelle_presence = 'absent' then 'Absent(e)' else 'Présence retirée' end,
    p_cle, to_jsonb(c) || jsonb_build_object('evaluation', to_jsonb(avant)), c.version + 1, change) returning id into j;
  if change and nouvelle_presence = 'absent' then
    insert into public.contacts (session_id, candidat_id, journal_id, cible, sens, canal, resultat, quand, par)
    values (c.session_id, c.id, j, 'candidat', 'entrant', 'autre', 'absent', public.maintenant(), auth.uid());
  end if;
  if change and nouvelle_presence is not null then
    perform prive.ecrire_salesforce(c, j, case nouvelle_presence when 'present' then 'Présent(e) à l''évaluation' else 'Absent(e) à l''évaluation' end);
  end if;
  return to_jsonb(e);
end $$;

-- Comité : placer une carte (modifiable), puis valider l'ensemble.
create function public.placer(p_candidat uuid, p_version int, p_decision text, p_motif text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e public.evaluations;
begin
  perform prive.exiger_contacts();
  select * into e from public.evaluations where candidat_id = p_candidat for update;
  if not found or e.presence is distinct from 'present' or e.decision_validee_le is not null then raise exception 'ACTION_IMPOSSIBLE'; end if;
  if e.version <> p_version then raise exception 'CONFLIT'; end if;
  if p_decision = 'non_retenu' and coalesce(p_motif, '') = '' then raise exception 'MOTIF_MANQUANT'; end if;
  update public.evaluations set decision = p_decision, motif_decision = case when p_decision = 'non_retenu' then p_motif end,
    version = version + 1, maj_par = auth.uid() where candidat_id = p_candidat returning * into e;
  return to_jsonb(e);
end $$;

create function public.valider_comite(p_session uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare s public.sessions; e record; c public.candidats; n public.candidats; j bigint; total int := 0;
begin
  perform prive.exiger_contacts();
  select * into s from public.sessions where id = p_session for update;
  if (select count(*) from public.evaluations where session_id = s.id and decision = 'a11') > s.places_a11
    or (select count(*) from public.evaluations where session_id = s.id and decision = 'a1') > s.places_a1 then raise exception 'GROUPE_COMPLET'; end if;
  for e in select v.* from public.evaluations v join public.candidats k on k.id = v.candidat_id
    where v.session_id = s.id and v.decision is not null and v.decision_validee_le is null and k.etape in ('evalue', 'liste_attente') loop
    select * into c from public.candidats where id = e.candidat_id for update;
    update public.candidats set version = version + 1, maj_par = auth.uid(),
      etape = case e.decision when 'attente' then 'liste_attente'::public.etape when 'non_retenu' then 'sorti'::public.etape else 'integre'::public.etape end,
      motif_sortie = case when e.decision = 'non_retenu' then e.motif_decision end where id = c.id returning * into n;
    update public.evaluations set decision_validee_le = public.maintenant(), version = version + 1 where candidat_id = c.id;
    insert into public.journal (session_id, candidat_id, par, quand, action, detail, avant, version_apres, annulable)
    values (c.session_id, c.id, auth.uid(), public.maintenant(), 'Décision du comité',
      case e.decision when 'a11' then 'Groupe A1.1' when 'a1' then 'Groupe A1' when 'attente' then 'Liste d''attente' else 'Non retenu' end,
      to_jsonb(c), n.version, true) returning id into j;
    perform prive.ecrire_salesforce(n, j, case e.decision when 'a11' then 'Intégré(e), groupe A1.1' when 'a1' then 'Intégré(e), groupe A1'
      when 'attente' then 'Liste d''attente' else e.motif_decision end);
    total := total + 1;
  end loop;
  return total;
end $$;

-- Remet en jeu une personne en liste d'attente (une place se libère).
create function public.rouvrir_decision(p_candidat uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform prive.exiger_contacts();
  update public.evaluations set decision_validee_le = null, decision = null, version = version + 1, maj_par = auth.uid()
    where candidat_id = p_candidat and exists (select 1 from public.candidats c where c.id = p_candidat and c.etape = 'liste_attente');
  if not found then raise exception 'ACTION_IMPOSSIBLE'; end if;
end $$;

create function public.cocher_salesforce(p_ids uuid[], p_fait boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform prive.exiger_contacts();
  update public.salesforce_lignes set fait_le = case when p_fait then public.maintenant() end,
    fait_par = case when p_fait then auth.uid() end where id = any (p_ids);
end $$;

-- Import. La liste des champs est fermée : une colonne interdite ou
-- inconnue fait échouer tout l'envoi, même si le navigateur était modifié.
create function public.importer(p_session uuid, p_lignes jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l jsonb; q jsonb; k text; nb int := 0; ignores int := 0; pr uuid; rf uuid; cid uuid; tour int; pid uuid;
begin
  perform prive.exiger_contacts();
  if not exists (select 1 from public.sessions where id = p_session and active and purgee_le is null) then raise exception 'SESSION_INCONNUE'; end if;
  if jsonb_typeof(p_lignes) <> 'array' or jsonb_array_length(p_lignes) > 2000 then raise exception 'DONNEE_REFUSEE'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_session::text, 1));
  for l in select value from jsonb_array_elements(p_lignes) loop
    for k in select jsonb_object_keys(l) loop
      if k not in ('tally_id', 'inscrit_le', 'civilite', 'nom', 'prenom', 'telephone', 'email', 'ville',
        'dossier_a_verifier', 'nouvelle_personne', 'prescripteur', 'referent') then raise exception 'DONNEE_REFUSEE'; end if;
      if k in ('prescripteur', 'referent') then
        if jsonb_typeof(l -> k) = 'object' then
          if exists (select 1 from jsonb_object_keys(l -> k) x where x not in ('structure', 'nom', 'prenom', 'telephone', 'email')) then raise exception 'DONNEE_REFUSEE'; end if;
        elsif jsonb_typeof(l -> k) <> 'null' then raise exception 'DONNEE_REFUSEE'; end if;
      elsif length(l ->> k) > 200 then raise exception 'DONNEE_REFUSEE'; end if;
    end loop;
    -- « nouvelle_personne » : Justine a tranché un doute, on ne compare plus.
    if exists (select 1 from public.candidats c where c.session_id = p_session and (
        (l ->> 'tally_id' is not null and c.tally_id = l ->> 'tally_id')
        or (not coalesce((l ->> 'nouvelle_personne')::boolean, false) and
            coalesce(l ->> 'telephone', '') <> '' and c.telephone = l ->> 'telephone')
        or (lower(c.nom) = lower(l ->> 'nom') and lower(c.prenom) = lower(l ->> 'prenom') and c.telephone = coalesce(l ->> 'telephone', ''))))
    then ignores := ignores + 1; continue; end if;
    pr := null; rf := null;
    for tour in 1..2 loop
      q := case tour when 1 then l -> 'prescripteur' else l -> 'referent' end;
      if q is null or jsonb_typeof(q) = 'null' then continue; end if;
      pid := null;
      select id into pid from public.prescripteurs p where p.session_id = p_session and (
        (coalesce(q ->> 'email', '') <> '' and lower(p.email) = lower(q ->> 'email'))
        or (lower(p.nom) = lower(coalesce(q ->> 'nom', '')) and lower(p.prenom) = lower(coalesce(q ->> 'prenom', ''))
            and lower(p.structure) = lower(coalesce(q ->> 'structure', '')) and (p.email = '' or coalesce(q ->> 'email', '') = ''))) limit 1;
      if pid is null then
        insert into public.prescripteurs (session_id, structure, nom, prenom, telephone, email)
        values (p_session, coalesce(q ->> 'structure', ''), coalesce(q ->> 'nom', ''), coalesce(q ->> 'prenom', ''),
          coalesce(q ->> 'telephone', ''), coalesce(q ->> 'email', '')) returning id into pid;
      end if;
      if tour = 1 then pr := pid; else rf := pid; end if;
    end loop;
    insert into public.candidats (session_id, tally_id, inscrit_le, civilite, nom, prenom, telephone, email, ville,
      dossier_a_verifier, prescripteur_id, referent_id, cree_le)
    values (p_session, nullif(l ->> 'tally_id', ''), (l ->> 'inscrit_le')::timestamptz, coalesce(l ->> 'civilite', ''),
      coalesce(l ->> 'nom', ''), coalesce(l ->> 'prenom', ''), coalesce(l ->> 'telephone', ''), coalesce(l ->> 'email', ''),
      coalesce(l ->> 'ville', ''), coalesce((l ->> 'dossier_a_verifier')::boolean, false), pr, rf, public.maintenant()) returning id into cid;
    insert into public.journal (session_id, candidat_id, par, quand, action) values (p_session, cid, auth.uid(), public.maintenant(), 'Inscription importée');
    nb := nb + 1;
  end loop;
  insert into public.journal (session_id, par, quand, action, detail)
  values (p_session, auth.uid(), public.maintenant(), 'Import', nb || ' ajoutés, ' || ignores || ' déjà connus');
  return jsonb_build_object('ajoutes', nb, 'ignores', ignores);
end $$;

-- Effacement d'une personne, à sa demande.
create function public.supprimer_personne(p_candidat uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.candidats;
begin
  perform prive.exiger_contacts();
  delete from public.candidats where id = p_candidat returning * into c;
  if not found then raise exception 'INTROUVABLE'; end if;
  delete from public.prescripteurs p where p.session_id = c.session_id
    and not exists (select 1 from public.candidats k where k.prescripteur_id = p.id or k.referent_id = p.id);
  insert into public.journal (session_id, par, quand, action) values (c.session_id, auth.uid(), public.maintenant(), 'Personne supprimée à sa demande');
end $$;

-- Fin de session : seuls les chiffres du bilan restent.
create function public.purger_session(p_session uuid, p_bilan jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not prive.est_admin() then raise exception 'INTERDIT' using errcode = '42501'; end if;
  delete from public.candidats where session_id = p_session;
  delete from public.prescripteurs where session_id = p_session;
  delete from public.journal where session_id = p_session;
  update public.sessions set bilan = p_bilan, purgee_le = public.maintenant() where id = p_session;
  if not found then raise exception 'SESSION_INCONNUE'; end if;
  insert into public.journal (session_id, par, quand, action) values (p_session, auth.uid(), public.maintenant(), 'Données personnelles de la session supprimées');
end $$;

-- Retour du prestataire d'envoi : réservé au serveur (clé secrète).
create function public.maj_envoi(p_contact uuid, p_id_externe text, p_statut text) returns void
language sql security definer set search_path = '' as $$
  update public.contacts set statut_envoi = p_statut, id_externe = coalesce(p_id_externe, id_externe)
  where (p_contact is not null and id = p_contact) or (p_contact is null and id_externe = p_id_externe)
$$;
create function public.reponse_recue(p_id_externe text, p_contenu text, p_note text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare k public.contacts; c public.candidats; e public.etape;
begin
  for k in select * from public.contacts where id_externe = p_id_externe loop
    select * into c from public.candidats where id = k.candidat_id for update;
    e := c.etape;
    if k.cible = 'candidat' and p_contenu = 'oui' and e = 'convoque' then e := 'convocation_confirmee';
    elsif k.cible = 'prescripteur' and e = 'attente_prescripteur' then e := 'a_rappeler'; end if;
    update public.candidats set etape = e, version = version + 1, maj_par = null,
      rappel_le = case when k.cible = 'candidat' then null else rappel_le end where id = c.id;
    insert into public.contacts (session_id, candidat_id, prescripteur_id, cible, sens, canal, resultat, note, quand)
    values (k.session_id, k.candidat_id, k.prescripteur_id, k.cible, 'entrant', k.canal, p_contenu, left(p_note, 1000), public.maintenant());
    if e = 'convocation_confirmee' and c.etape <> e then
      c.etape := e; perform prive.ecrire_salesforce(c, null, 'Rendez-vous confirmé');
    end if;
  end loop;
  return found;
end $$;

------------------------------------------------------------------ Qui peut appeler quoi
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema prive from public, anon, authenticated;
grant execute on function prive.role_actuel(), prive.gere_contacts(), prive.est_admin(), prive.est_equipe() to authenticated;
grant execute on function public.maintenant(), public.regler_horloge(int),
  public.agir(uuid, int, text, jsonb, uuid), public.enregistrer_message(jsonb, text, uuid, text, text, text, uuid, boolean),
  public.annuler(bigint), public.candidats_convoques(), public.enregistrer_evaluation(uuid, int, jsonb, uuid),
  public.placer(uuid, int, text, text), public.valider_comite(uuid), public.rouvrir_decision(uuid),
  public.cocher_salesforce(uuid[], boolean), public.importer(uuid, jsonb), public.supprimer_personne(uuid),
  public.purger_session(uuid, jsonb) to authenticated;
grant execute on function public.maj_envoi(uuid, text, text), public.reponse_recue(text, text, text), public.maintenant() to service_role;
