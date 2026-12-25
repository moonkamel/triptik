-- Version de test seulement : entrer avec le mail et le mot de passe, sans code du téléphone.
-- Éteint au départ. Sur la version réelle, la base refuse de l'allumer.
alter table public.environnement add column sans_code boolean not null default false,
  add constraint sans_code_test_seulement check (type = 'test' or not sans_code);

create or replace function prive.role_actuel() returns text
language sql stable security definer set search_path = '' as $$
  select p.role::text from public.profils p
  where p.id = auth.uid() and p.actif and (coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    or exists (select 1 from public.environnement e where e.id = 1 and e.type = 'test' and e.sans_code))
$$;
