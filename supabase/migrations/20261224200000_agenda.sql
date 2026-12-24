-- Lien avec Google Agenda. Tables fermées au navigateur : seul le serveur y accède.
create table public.google_agendas (
  profil_id uuid primary key references public.profils (id) on delete cascade,
  -- Accès Google, chiffré avec AGENDA_CLE. Illisible depuis la base seule. Vide : à relier de nouveau.
  jeton text not null default '',
  calendrier text not null default '',
  relie_le timestamptz not null default now(),
  maj_le timestamptz
);
-- Dernier état commun aux deux agendas : il dit de quel côté une date a changé. Aucun nom, aucun texte.
create table public.google_evenements (
  profil_id uuid not null references public.google_agendas (profil_id) on delete cascade,
  evenement uuid not null,
  quand timestamptz not null,
  empreinte text not null,
  -- Ancienne date d'un rendez-vous déplacé dans Google, tant que la personne n'a pas été prévenue.
  avant timestamptz,
  primary key (profil_id, evenement)
);
alter table public.google_agendas enable row level security;
alter table public.google_evenements enable row level security;
revoke all on public.google_agendas, public.google_evenements from anon, authenticated;
grant all on public.google_agendas, public.google_evenements to service_role;
