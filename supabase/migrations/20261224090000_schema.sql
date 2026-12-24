-- Triptik Recrutement : tables, droits et temps réel.
-- Règle générale : la lecture passe par les politiques RLS, l'écriture des
-- données de candidats passe uniquement par les fonctions du fichier suivant.

create schema prive;
revoke all on schema prive from public;
grant usage on schema prive to authenticated;

create type public.role_equipe as enum ('admin', 'accompagnement', 'formateur');
create type public.etape as enum (
  'a_appeler', 'a_rappeler', 'attente_prescripteur', 'convoque',
  'convocation_confirmee', 'evalue', 'integre', 'liste_attente', 'sorti');

create table public.profils (
  id uuid primary key references auth.users (id) on delete cascade,
  prenom text not null check (length(prenom) between 1 and 60),
  role public.role_equipe not null,
  actif boolean not null default true,
  cree_le timestamptz not null default now()
);

-- Une seule ligne : dit si la base est celle de test ou la vraie.
-- Le décalage d'horloge ne sert qu'aux tests (« avancer la date »).
create table public.environnement (
  id int primary key default 1 check (id = 1),
  type text not null default 'reel' check (type in ('test', 'reel')),
  decalage interval not null default '0',
  check (type = 'test' or decalage = '0')
);
insert into public.environnement default values;

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  active boolean not null default true,
  date_debut date not null,
  date_fin date not null check (date_fin >= date_debut),
  date_rentree date not null,
  heure_rentree text not null default '9h30',
  places_a11 int not null default 10 check (places_a11 between 0 and 200),
  places_a1 int not null default 10 check (places_a1 between 0 and 200),
  adresse text not null,
  signataire text not null,
  telephone_equipe text not null default '',
  mode_envoi text not null default 'manuel' check (mode_envoi in ('manuel', 'connecte')),
  whatsapp boolean not null default false,
  sms_economique boolean not null default false,
  delais jsonb not null default '{
    "premier_appel": 2, "sms_puis_appel": 2, "appel_puis_relance": 2,
    "relance_puis_prescripteur": 2, "prescripteur_relance": 3,
    "prescripteur_abandon": 3, "convocation_relance": 2,
    "rappel_evaluation": 2, "annonce_relance": 2, "purge_apres": 30}',
  bilan jsonb,
  purgee_le timestamptz,
  cree_le timestamptz not null default now()
);
create unique index une_session_active on public.sessions (active) where active;

create table public.creneaux (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  debut timestamptz not null,
  places int not null check (places between 0 and 200),
  a_verifier boolean not null default false,
  unique (session_id, debut)
);

create table public.modeles (
  cle text primary key,
  nom text not null,
  ordre int not null default 0,
  objet text not null default '',
  corps text not null
);

create table public.correspondances (
  champ text primary key,
  colonne text not null check (length(colonne) < 200)
);

create table public.prescripteurs (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  structure text not null default '',
  nom text not null default '',
  prenom text not null default '',
  telephone text not null default '',
  email text not null default ''
);
create index on public.prescripteurs (session_id);

create table public.candidats (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  tally_id text,
  inscrit_le timestamptz,
  civilite text not null default '',
  nom text not null default '',
  prenom text not null default '',
  telephone text not null default '',
  email text not null default '',
  ville text not null default '',
  prescripteur_id uuid references public.prescripteurs (id),
  referent_id uuid references public.prescripteurs (id),
  dossier_a_verifier boolean not null default false,
  verifie boolean not null default false,
  etape public.etape not null default 'a_appeler',
  motif_sortie text,
  rappel_le timestamptz,
  ne_plus_contacter boolean not null default false,
  creneau_id uuid references public.creneaux (id),
  creneau_choisi_le timestamptz,
  responsable_id uuid references public.profils (id),
  reponses jsonb not null default '{}',
  note text not null default '' check (length(note) <= 1000),
  version int not null default 1,
  cree_le timestamptz not null default now(),
  maj_par uuid references public.profils (id) on delete set null,
  check ((etape = 'sorti') = (motif_sortie is not null)),
  check (motif_sortie is null or motif_sortie in (
    'Candidature refusée', 'Candidat plus intéressé', 'Inéligible', 'Pas de nouvelles',
    'Problème disponibilité y compris enfants', 'Réorientation', 'Erreur d''orientation',
    'Plus disponible', 'Niveau inadapté', 'Indisponible', 'Report', 'Injoignable'))
);
create index on public.candidats (session_id);
create index on public.candidats (prescripteur_id);
create index on public.candidats (referent_id);
create index on public.candidats (creneau_id);
create unique index un_seul_par_tally on public.candidats (session_id, tally_id) where tally_id is not null;

-- Séparée des candidats : Hélène et Ryad y accèdent sans voir les téléphones.
create table public.evaluations (
  candidat_id uuid primary key references public.candidats (id) on delete cascade,
  session_id uuid not null references public.sessions (id) on delete cascade,
  presence text check (presence in ('present', 'absent')),
  fr_po text check (fr_po in ('infra_a11', 'a11', 'a1', 'a2')),
  fr_co text check (fr_co in ('infra_a11', 'a11', 'a1', 'a2')),
  fr_pe text check (fr_pe in ('infra_a11', 'a11', 'a1', 'a2')),
  fr_ce text check (fr_ce in ('infra_a11', 'a11', 'a1', 'a2')),
  num_smartphone text check (num_smartphone in ('neant', 'debutant', 'intermediaire', 'avance')),
  num_ordinateur text check (num_ordinateur in ('neant', 'debutant', 'intermediaire', 'avance')),
  commentaire text not null default '' check (length(commentaire) <= 1000),
  decision text check (decision in ('a11', 'a1', 'attente', 'non_retenu')),
  motif_decision text,
  decision_validee_le timestamptz,
  version int not null default 1,
  maj_par uuid references public.profils (id) on delete set null
);
create index on public.evaluations (session_id);

-- Qui a fait quoi, quand. « avant » permet d'annuler ; vidé à la suppression.
create table public.journal (
  id bigint generated always as identity primary key,
  session_id uuid references public.sessions (id) on delete cascade,
  candidat_id uuid references public.candidats (id) on delete cascade,
  par uuid references public.profils (id) on delete set null,
  quand timestamptz not null default now(),
  action text not null,
  detail text not null default '',
  cle uuid unique,
  avant jsonb,
  version_apres int,
  annulable boolean not null default false,
  annule_le timestamptz
);
create index on public.journal (candidat_id, id desc);
create index on public.journal (session_id, id desc);

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  candidat_id uuid not null references public.candidats (id) on delete cascade,
  prescripteur_id uuid references public.prescripteurs (id) on delete set null,
  journal_id bigint references public.journal (id) on delete set null,
  cible text not null check (cible in ('candidat', 'prescripteur')),
  sens text not null default 'sortant' check (sens in ('sortant', 'entrant')),
  canal text not null check (canal in ('appel', 'sms', 'mail', 'whatsapp', 'autre')),
  modele text,
  resultat text,
  texte text not null default '',
  note text not null default '',
  statut_envoi text check (statut_envoi in ('en_cours', 'envoye', 'recu', 'echec')),
  id_externe text,
  quand timestamptz not null,
  par uuid references public.profils (id) on delete set null,
  annule_le timestamptz
);
create index on public.contacts (session_id);
create index on public.contacts (candidat_id);
create index on public.contacts (journal_id);
create index on public.contacts (id_externe) where id_externe is not null;

create table public.salesforce_lignes (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  candidat_id uuid not null references public.candidats (id) on delete cascade,
  journal_id bigint references public.journal (id) on delete set null,
  date_evaluation timestamptz,
  statut_piste text not null check (statut_piste in ('contacté', 'KO abandon')),
  reponse text not null,
  cree_le timestamptz not null,
  fait_le timestamptz,
  fait_par uuid references public.profils (id) on delete set null
);
create index on public.salesforce_lignes (session_id);
create index on public.salesforce_lignes (candidat_id);

------------------------------------------------------------------ Droits

-- Rôle de la personne connectée. Vide si la double authentification n'est
-- pas passée (aal2) ou si le compte est désactivé : rien n'est alors visible.
create function prive.role_actuel() returns text
language sql stable security definer set search_path = '' as $$
  select p.role::text from public.profils p
  where p.id = auth.uid() and p.actif and coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
$$;
create function prive.gere_contacts() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(prive.role_actuel() in ('admin', 'accompagnement'), false)
$$;
create function prive.est_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(prive.role_actuel() = 'admin', false)
$$;
create function prive.est_equipe() returns boolean
language sql stable security definer set search_path = '' as $$
  select prive.role_actuel() is not null
$$;
revoke all on all functions in schema prive from public;
grant execute on all functions in schema prive to authenticated;

do $$ declare t text; begin
  foreach t in array array['profils','environnement','sessions','creneaux','modeles','correspondances',
    'prescripteurs','candidats','evaluations','journal','contacts','salesforce_lignes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
revoke select on public.journal from authenticated;
grant select (id, session_id, candidat_id, par, quand, action, detail, annulable, annule_le) on public.journal to authenticated;

create policy lecture on public.profils for select to authenticated using ((select prive.est_equipe()));
create policy lecture on public.environnement for select to authenticated using ((select prive.est_equipe()));
create policy lecture on public.sessions for select to authenticated using ((select prive.est_equipe()));
create policy lecture on public.creneaux for select to authenticated using ((select prive.est_equipe()));
create policy lecture on public.evaluations for select to authenticated using ((select prive.est_equipe()));
create policy lecture on public.modeles for select to authenticated using ((select prive.gere_contacts()));
create policy lecture on public.correspondances for select to authenticated using ((select prive.gere_contacts()));
create policy lecture on public.prescripteurs for select to authenticated using ((select prive.gere_contacts()));
create policy lecture on public.candidats for select to authenticated using ((select prive.gere_contacts()));
create policy lecture on public.contacts for select to authenticated using ((select prive.gere_contacts()));
create policy lecture on public.salesforce_lignes for select to authenticated using ((select prive.gere_contacts()));
create policy lecture on public.journal for select to authenticated using ((select prive.gere_contacts()));

-- Réglages : Tarik seulement.
grant insert, update, delete on public.creneaux to authenticated;
grant insert, delete on public.sessions to authenticated;
grant update (nom, active, date_debut, date_fin, date_rentree, heure_rentree, places_a11, places_a1, adresse,
  signataire, telephone_equipe, mode_envoi, whatsapp, sms_economique, delais) on public.sessions to authenticated;
grant update (objet, corps) on public.modeles to authenticated;
revoke delete on public.sessions from authenticated;
create policy reglages_i on public.sessions for insert to authenticated with check ((select prive.est_admin()));
create policy reglages_u on public.sessions for update to authenticated using ((select prive.est_admin())) with check ((select prive.est_admin()));
create policy reglages_i on public.creneaux for insert to authenticated with check ((select prive.est_admin()));
create policy reglages_u on public.creneaux for update to authenticated using ((select prive.est_admin())) with check ((select prive.est_admin()));
create policy reglages_d on public.creneaux for delete to authenticated using ((select prive.est_admin()));
create policy reglages_u on public.modeles for update to authenticated using ((select prive.est_admin())) with check ((select prive.est_admin()));

-- Correspondance de colonnes mémorisée à l'import.
grant insert, update, delete on public.correspondances to authenticated;
create policy ecriture on public.correspondances for all to authenticated
  using ((select prive.gere_contacts())) with check ((select prive.gere_contacts()));

-- Toute modification de réglage laisse une trace, sans les valeurs.
create function prive.tracer_reglage() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    insert into public.journal (par, action, detail) values (auth.uid(), 'Réglage modifié', tg_argv[0]);
  end if;
  return null;
end $$;
create trigger trace after insert or update on public.sessions for each statement execute function prive.tracer_reglage('Session');
create trigger trace after insert or update or delete on public.creneaux for each statement execute function prive.tracer_reglage('Créneaux');
create trigger trace after update on public.modeles for each statement execute function prive.tracer_reglage('Modèles de messages');

------------------------------------------------------------------ Temps réel

alter publication supabase_realtime add table
  public.candidats, public.contacts, public.evaluations, public.creneaux, public.sessions,
  public.prescripteurs, public.salesforce_lignes, public.modeles, public.environnement;

-- « Justine est sur cette fiche » : canal privé, équipe contacts seulement.
create policy presence_lecture on realtime.messages for select to authenticated
  using (realtime.topic() = 'presence-fiches' and extension = 'presence' and (select prive.gere_contacts()));
create policy presence_ecriture on realtime.messages for insert to authenticated
  with check (realtime.topic() = 'presence-fiches' and extension = 'presence' and (select prive.gere_contacts()));
