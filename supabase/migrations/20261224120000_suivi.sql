-- Suivi social. Seul le rôle « accompagnement » lit et écrit les dossiers.
-- L'administrateur n'obtient que des nombres, par la fonction suivi_chiffres().
-- Ni donnée de santé, ni copie de papiers, ni numéro de sécurité sociale, ni mot de passe.

create function prive.fait_suivi() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(prive.role_actuel() = 'accompagnement', false)
$$;
revoke all on function prive.fait_suivi() from public;
grant execute on function prive.fait_suivi() to authenticated;

-- Reconnaît un numéro de sécurité sociale écrit dans un texte libre.
create function prive.sans_numero(t text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(t, '') !~* '(^|\D)[12][ .-]?\d{2}[ .-]?(0[1-9]|1[0-2]|[2-9]\d)[ .-]?(\d{2}|2[AB])[ .-]?\d{3}[ .-]?\d{3}([ .-]?\d{2})?(\D|$)'
$$;
revoke all on function prive.sans_numero(text) from public;
grant execute on function prive.sans_numero(text) to authenticated;

create table public.suivi_groupes (
  id uuid primary key default gen_random_uuid(),
  nom text not null unique check (length(nom) between 1 and 60),
  ordre int not null unique,
  session_id uuid unique references public.sessions (id) on delete set null,
  cree_le timestamptz not null default now()
);

-- La copie du nom et du téléphone laisse le dossier vivre après la purge du recrutement.
create table public.suivi_dossiers (
  id uuid primary key default gen_random_uuid(),
  groupe_id uuid not null references public.suivi_groupes (id) on delete restrict,
  candidat_id uuid unique references public.candidats (id) on delete set null,
  prenom text not null check (length(prenom) between 1 and 100),
  nom text not null check (length(nom) between 1 and 100),
  telephone text not null default '' check (length(telephone) <= 30),
  email text not null default '' check (length(email) <= 200),
  informe_le date not null,
  statut text not null default 'actif' check (statut in ('actif', 'clos')),
  clos_le date,
  objectifs jsonb not null default '[]' check (jsonb_typeof(objectifs) = 'array' and length(objectifs::text) < 8000 and prive.sans_numero(objectifs::text)),
  mandat_fin date,
  dernier_contact date not null default (public.maintenant() at time zone 'Europe/Paris')::date,
  version int not null default 1,
  cree_le timestamptz not null default now()
);
create index on public.suivi_dossiers (groupe_id);

create table public.suivi_demarches (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references public.suivi_dossiers (id) on delete cascade,
  -- Handicap et aide médicale de l'État révèlent la santé ou la situation : guides seulement, jamais rattachés.
  code text not null check (code ~ '^[a-z0-9-]{2,40}$' and code not in ('mdph', 'ame')),
  titre text not null check (length(titre) between 1 and 120 and prive.sans_numero(titre)),
  etat text not null default 'a_preparer' check (etat in ('a_preparer', 'deposee', 'bloquee', 'finie', 'abandonnee')),
  fait jsonb not null default '[]' check (jsonb_typeof(fait) = 'array' and length(fait::text) < 2000),
  echeance date,
  deposee_le date,
  finie_le date,
  note text not null default '' check (length(note) <= 2000 and prive.sans_numero(note)),
  version int not null default 1,
  cree_le timestamptz not null default now()
);
create index on public.suivi_demarches (dossier_id);

create table public.suivi_evenements (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references public.suivi_dossiers (id) on delete cascade,
  type text not null check (type in ('rdv', 'appel', 'message', 'entretien', 'note')),
  quand timestamptz not null,
  texte text not null default '' check (length(texte) <= 2000 and prive.sans_numero(texte)),
  fait boolean not null default true,
  version int not null default 1,
  cree_le timestamptz not null default now()
);
create index on public.suivi_evenements (dossier_id, quand);

do $$ declare t text; begin
  foreach t in array array['suivi_groupes', 'suivi_dossiers', 'suivi_demarches', 'suivi_evenements'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy suivi on public.%I for all to authenticated using ((select prive.fait_suivi())) with check ((select prive.fait_suivi()))', t);
  end loop;
end $$;
grant insert (id, nom, ordre, session_id), update (nom, session_id) on public.suivi_groupes to authenticated;
grant insert (id, groupe_id, candidat_id, prenom, nom, telephone, email, informe_le), delete,
  update (groupe_id, prenom, nom, telephone, email, statut, clos_le, objectifs, mandat_fin) on public.suivi_dossiers to authenticated;
grant insert (id, dossier_id, code, titre, echeance), delete, update (etat, fait, echeance, deposee_le, finie_le, note) on public.suivi_demarches to authenticated;
grant insert (id, dossier_id, type, quand, texte, fait), delete, update (quand, texte, fait) on public.suivi_evenements to authenticated;

create function prive.suivi_version() returns trigger
language plpgsql set search_path = '' as $$
begin new.version := old.version + 1; return new; end $$;
create trigger version before update on public.suivi_dossiers for each row execute function prive.suivi_version();
create trigger version before update on public.suivi_demarches for each row execute function prive.suivi_version();
create trigger version before update on public.suivi_evenements for each row execute function prive.suivi_version();

-- Le dernier contact suit les échanges réels : une note seule ne compte pas, un rendez-vous à venir non plus.
create function prive.suivi_contact() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.type <> 'note' and new.fait and new.quand <= public.maintenant() + interval '1 day' then
    update public.suivi_dossiers set dernier_contact = (new.quand at time zone 'Europe/Paris')::date
      where id = new.dossier_id and dernier_contact < (new.quand at time zone 'Europe/Paris')::date;
  end if;
  return null;
end $$;
create trigger contact after insert or update on public.suivi_evenements for each row execute function prive.suivi_contact();

-- Une trace des ouvertures et suppressions, sans nom ni contenu.
create function prive.suivi_trace() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    insert into public.journal (par, quand, action) values (auth.uid(), public.maintenant(),
      case tg_op when 'INSERT' then 'Dossier de suivi ouvert' else 'Dossier de suivi supprimé' end);
  end if;
  return null;
end $$;
create trigger trace after insert or delete on public.suivi_dossiers for each row execute function prive.suivi_trace();

-- Pour Tarik : des nombres. Sous 5 dossiers, le nombre par démarche est masqué (null).
create function public.suivi_chiffres() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(prive.role_actuel() in ('admin', 'accompagnement'), false) then raise exception 'INTERDIT' using errcode = '42501'; end if;
  return jsonb_build_object(
    'groupes', (select coalesce(jsonb_agg(jsonb_build_object('nom', g.nom,
        'actifs', (select count(*) from public.suivi_dossiers d where d.groupe_id = g.id and d.statut = 'actif'),
        'clos', (select count(*) from public.suivi_dossiers d where d.groupe_id = g.id and d.statut = 'clos')) order by g.ordre desc), '[]') from public.suivi_groupes g),
    'demarches', (select jsonb_build_object('en_cours', count(*) filter (where etat in ('a_preparer', 'deposee', 'bloquee')), 'finies', count(*) filter (where etat = 'finie')) from public.suivi_demarches),
    'par_demarche', (select coalesce(jsonb_agg(jsonb_build_object('code', x.code, 'dossiers', case when x.n >= 5 then x.n end) order by x.code), '[]')
      from (select code, count(distinct dossier_id) n from public.suivi_demarches group by code) x));
end $$;
revoke all on function public.suivi_chiffres() from public, anon;
grant execute on function public.suivi_chiffres() to authenticated;

-- Droit à l'effacement : supprimer une personne efface aussi son suivi.
-- La purge de fin de session, elle, laisse le suivi en place (candidat_id devient vide).
create or replace function public.supprimer_personne(p_candidat uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.candidats;
begin
  perform prive.exiger_contacts();
  delete from public.suivi_dossiers where candidat_id = p_candidat;
  delete from public.candidats where id = p_candidat returning * into c;
  if not found then raise exception 'INTROUVABLE'; end if;
  delete from public.prescripteurs p where p.session_id = c.session_id
    and not exists (select 1 from public.candidats k where k.prescripteur_id = p.id or k.referent_id = p.id);
  insert into public.journal (session_id, par, quand, action) values (c.session_id, auth.uid(), public.maintenant(), 'Personne supprimée à sa demande');
end $$;

insert into public.suivi_groupes (nom, ordre, session_id)
  values ('Session 2', 2, null), ('Session 3', 3, null), ('Session 4', 4, (select id from public.sessions where nom = 'Session 4'));
