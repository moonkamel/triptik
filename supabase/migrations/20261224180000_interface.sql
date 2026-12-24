-- Nouvelle interface : chiffres pour les financeurs, et retour en arrière fidèle.

-- Annuler un échange (ou un « a eu lieu ») remet le dernier contact à sa vraie date.
create or replace function prive.suivi_contact() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  jour date;
begin
  if tg_op <> 'DELETE' and new.type <> 'note' and new.fait and new.quand <= public.maintenant() + interval '1 day' then
    update public.suivi_dossiers set dernier_contact = (new.quand at time zone 'Europe/Paris')::date
      where id = new.dossier_id and dernier_contact < (new.quand at time zone 'Europe/Paris')::date;
  end if;
  if tg_op <> 'INSERT' and old.type <> 'note' and old.fait then
    jour := (old.quand at time zone 'Europe/Paris')::date;
    if tg_op = 'DELETE' or not new.fait or new.quand < old.quand then
      -- Seulement si cette ligne donnait la date affichée. Jamais avant l'ouverture du dossier.
      update public.suivi_dossiers d set dernier_contact = greatest((d.cree_le at time zone 'Europe/Paris')::date,
          (select max((e.quand at time zone 'Europe/Paris')::date) from public.suivi_evenements e
            where e.dossier_id = d.id and e.type <> 'note' and e.fait and e.quand <= public.maintenant() + interval '1 day'))
        where d.id = old.dossier_id and d.dernier_contact = jour;
    end if;
  end if;
  return null;
end $$;
drop trigger contact on public.suivi_evenements;
create trigger contact after insert or update or delete on public.suivi_evenements for each row execute function prive.suivi_contact();

create or replace function public.suivi_chiffres() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(prive.role_actuel() in ('admin', 'accompagnement'), false) then raise exception 'INTERDIT' using errcode = '42501'; end if;
  return jsonb_build_object(
    'groupes', (select coalesce(jsonb_agg(jsonb_build_object('nom', g.nom,
        'actifs', (select count(*) from public.suivi_dossiers d where d.groupe_id = g.id and d.statut = 'actif'),
        'clos', (select count(*) from public.suivi_dossiers d where d.groupe_id = g.id and d.statut = 'clos')) order by g.ordre desc), '[]') from public.suivi_groupes g),
    'personnes', (select count(*) from public.suivi_dossiers),
    'rendez_vous', (select count(*) from public.suivi_evenements where type = 'rdv' and fait),
    'demarches', (select jsonb_build_object('en_cours', count(*) filter (where etat in ('a_preparer', 'deposee', 'bloquee')), 'finies', count(*) filter (where etat = 'finie')) from public.suivi_demarches),
    -- Sous 5 réponses, la moyenne pourrait désigner quelqu'un : elle reste vide.
    'delai_reponse', (select case when count(distinct dossier_id) >= 5 then round(avg(finie_le - deposee_le)) end from public.suivi_demarches where etat = 'finie' and deposee_le is not null and finie_le >= deposee_le),
    'par_demarche', (select coalesce(jsonb_agg(jsonb_build_object('code', x.code, 'dossiers', case when x.n >= 5 then x.n end) order by x.code), '[]')
      from (select code, count(distinct dossier_id) n from public.suivi_demarches group by code) x));
end $$;
