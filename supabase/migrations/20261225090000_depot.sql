-- Dépôt de papiers par la personne suivie, avec un lien personnel, limité dans le temps.
-- Le lien permet d'envoyer, jamais de lire. Les fichiers arrivent ici déjà chiffrés par le serveur (DOCUMENTS_CLE).

create table public.suivi_liens (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references public.suivi_dossiers (id) on delete cascade,
  -- Seulement l'empreinte : la base seule ne permet pas de retrouver un lien.
  empreinte text not null unique check (empreinte ~ '^[0-9a-f]{64}$'),
  -- [{ "x": démarche ou null, "p": "p0" ou "", "t": "Avis d'impôt" }]
  pieces jsonb not null,
  expire_le timestamptz not null,
  coupe_le timestamptz,
  cree_le timestamptz not null default public.maintenant()
);
create index on public.suivi_liens (dossier_id);

create table public.suivi_documents (
  id uuid primary key,
  dossier_id uuid not null references public.suivi_dossiers (id) on delete cascade,
  lien_id uuid references public.suivi_liens (id) on delete set null,
  demarche_id uuid references public.suivi_demarches (id) on delete set null,
  piece text not null default '' check (piece ~ '^(p\d{1,2})?$'),
  titre text not null check (length(titre) between 1 and 120),
  type text not null check (type in ('image/jpeg', 'application/pdf')),
  taille int not null check (taille between 1 and 4200000),
  contenu bytea not null,
  recu_le timestamptz not null default public.maintenant(),
  vu_le timestamptz,
  valide boolean not null default false,
  efface_le date not null
);
create index on public.suivi_documents (dossier_id);
create index on public.suivi_documents (lien_id);
create index on public.suivi_documents (demarche_id);
create index on public.suivi_documents (efface_le);

alter table public.suivi_liens enable row level security;
alter table public.suivi_documents enable row level security;
revoke all on public.suivi_liens, public.suivi_documents from anon, authenticated;
grant all on public.suivi_liens, public.suivi_documents to service_role;
-- Ni l'empreinte du lien, ni le contenu chiffré ne sont lisibles depuis le navigateur.
grant select (id, dossier_id, pieces, expire_le, coupe_le, cree_le) on public.suivi_liens to authenticated;
grant select (id, dossier_id, demarche_id, piece, titre, type, taille, recu_le, vu_le, valide, efface_le), update (valide), delete on public.suivi_documents to authenticated;
create policy suivi on public.suivi_liens for select to authenticated using ((select prive.fait_suivi()));
create policy suivi on public.suivi_documents for all to authenticated
  using ((select prive.fait_suivi()) and efface_le > (public.maintenant() at time zone 'Europe/Paris')::date) with check ((select prive.fait_suivi()));

create function prive.exiger_suivi() returns void language plpgsql stable security definer set search_path = '' as $$
begin if not prive.fait_suivi() then raise exception 'INTERDIT' using errcode = '42501'; end if; end $$;
revoke all on function prive.exiger_suivi() from public;

-- Un seul lien actif par personne : en créer un coupe le précédent.
create function public.lien_creer(p_dossier uuid, p_empreinte text, p_pieces jsonb, p_jours int) returns void
language plpgsql security definer set search_path = '' as $$
declare k jsonb;
begin
  perform prive.exiger_suivi();
  if p_jours is null or p_jours not between 1 and 14 or p_pieces is null or jsonb_typeof(p_pieces) <> 'array' or jsonb_array_length(p_pieces) not between 1 and 20 then raise exception 'DONNEE_REFUSEE' using errcode = '23514'; end if;
  for k in select * from jsonb_array_elements(p_pieces) loop
    if jsonb_typeof(k) <> 'object' or coalesce(length(btrim(k ->> 't')), 0) not between 1 and 120 or not prive.sans_numero(k ->> 't') or coalesce(k ->> 'p', '-') !~ '^(p\d{1,2})?$'
      or (k ->> 'x' is not null and not exists (select 1 from public.suivi_demarches d where d.id = (k ->> 'x')::uuid and d.dossier_id = p_dossier)) then raise exception 'DONNEE_REFUSEE' using errcode = '23514'; end if;
  end loop;
  perform 1 from public.suivi_dossiers where id = p_dossier and statut = 'actif' for update;
  if not found then raise exception 'INTROUVABLE'; end if;
  update public.suivi_liens set coupe_le = public.maintenant() where dossier_id = p_dossier and coupe_le is null;
  insert into public.suivi_liens (dossier_id, empreinte, pieces, expire_le) values (p_dossier, p_empreinte, p_pieces, public.maintenant() + make_interval(days => p_jours));
  insert into public.journal (par, quand, action) values (auth.uid(), public.maintenant(), 'Lien de dépôt créé');
end $$;

create function public.lien_couper(p_dossier uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform prive.exiger_suivi();
  update public.suivi_liens set coupe_le = public.maintenant() where dossier_id = p_dossier and coupe_le is null;
end $$;

create function prive.lien_ouvert(p_empreinte text) returns public.suivi_liens
language sql stable security definer set search_path = '' as $$
  select l.* from public.suivi_liens l join public.suivi_dossiers d on d.id = l.dossier_id
  where l.empreinte = p_empreinte and l.coupe_le is null and l.expire_le > public.maintenant() and d.statut = 'actif'
$$;
revoke all on function prive.lien_ouvert(text) from public;

-- Côté personne suivie, par le serveur seulement : la liste demandée et le nombre d'envois. Aucun nom, aucun fichier.
create function public.depot_lire(p_empreinte text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('expire', l.expire_le, 'pieces', (select jsonb_agg(jsonb_build_object('t', k.v ->> 't', 'n',
      (select count(*) from public.suivi_documents d where d.lien_id = l.id and d.piece = k.v ->> 'p' and d.demarche_id is not distinct from (k.v ->> 'x')::uuid and d.titre = k.v ->> 't')) order by k.i)
    from jsonb_array_elements(l.pieces) with ordinality k (v, i)))
  from prive.lien_ouvert(p_empreinte) l where l.id is not null
$$;

-- À qui appartient le lien : le serveur en a besoin pour chiffrer le fichier au nom du dossier.
create function public.depot_dossier(p_empreinte text) returns uuid
language sql stable security definer set search_path = '' as $$ select l.dossier_id from prive.lien_ouvert(p_empreinte) l $$;

create function public.depot_ajouter(p_empreinte text, p_id uuid, p_rang int, p_type text, p_taille int, p_contenu text) returns text
language plpgsql security definer set search_path = '' as $$
declare l public.suivi_liens; k jsonb;
begin
  -- Le verrou évite que deux envois simultanés dépassent la limite.
  perform 1 from public.suivi_liens where empreinte = p_empreinte for update;
  l := prive.lien_ouvert(p_empreinte);
  if l.id is null then return 'LIEN_EXPIRE'; end if;
  if exists (select 1 from public.suivi_documents where id = p_id and lien_id = l.id) then return 'OK'; end if;
  if (select count(*) from public.suivi_documents where lien_id = l.id) >= 30 then return 'TROP'; end if;
  k := l.pieces -> p_rang;
  if p_rang < 0 or k is null then return 'DONNEE_REFUSEE'; end if;
  insert into public.suivi_documents (id, dossier_id, lien_id, demarche_id, piece, titre, type, taille, contenu, efface_le)
    values (p_id, l.dossier_id, l.id, (select d.id from public.suivi_demarches d where d.id = (k ->> 'x')::uuid), k ->> 'p', k ->> 't', p_type, p_taille, decode(p_contenu, 'base64'),
      (public.maintenant() at time zone 'Europe/Paris')::date + 90);
  return 'OK';
end $$;

-- Rend le contenu chiffré ; seul le serveur a la clé. Chaque ouverture laisse une trace, sans nom.
create function public.document_ouvrir(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.suivi_documents;
begin
  perform prive.exiger_suivi();
  update public.suivi_documents set vu_le = coalesce(vu_le, public.maintenant()) where id = p_id and efface_le > (public.maintenant() at time zone 'Europe/Paris')::date returning * into d;
  if d.id is null then return null; end if;
  insert into public.journal (par, quand, action) values (auth.uid(), public.maintenant(), 'Document ouvert');
  return jsonb_build_object('dossier', d.dossier_id, 'type', d.type, 'contenu', encode(d.contenu, 'base64'));
end $$;
create function public.document_garder(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform prive.exiger_suivi();
  update public.suivi_documents set efface_le = (public.maintenant() at time zone 'Europe/Paris')::date + 90 where id = p_id and efface_le > (public.maintenant() at time zone 'Europe/Paris')::date;
end $$;

create function public.depot_menage() returns void
language sql security definer set search_path = '' as $$
  delete from public.suivi_documents where efface_le <= (public.maintenant() at time zone 'Europe/Paris')::date;
  delete from public.suivi_liens where coalesce(coupe_le, expire_le) < public.maintenant() - interval '90 days';
$$;

revoke all on function public.lien_creer(uuid, text, jsonb, int), public.lien_couper(uuid), public.document_ouvrir(uuid), public.document_garder(uuid),
  public.depot_lire(text), public.depot_dossier(text), public.depot_ajouter(text, uuid, int, text, int, text), public.depot_menage() from public, anon, authenticated;
grant execute on function public.lien_creer(uuid, text, jsonb, int), public.lien_couper(uuid), public.document_ouvrir(uuid), public.document_garder(uuid) to authenticated;
grant execute on function public.depot_lire(text), public.depot_dossier(text), public.depot_ajouter(text, uuid, int, text, int, text), public.depot_menage() to service_role;

-- Effacement chaque nuit, même si personne n'ouvre l'outil.
create extension if not exists pg_cron;
select cron.schedule('depot-menage', '15 2 * * *', 'select public.depot_menage()');
