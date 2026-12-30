-- Le premier dépôt est offert aux 50 premiers créateurs. Un jeu refusé rend la place.
update public.settings set free_deposits = 50;

create function private.free_left() returns int
language sql stable security definer set search_path = '' as $$
  select greatest(0, (select free_deposits from public.settings)
    - (select count(*) from public.deposits where fee_cents = 0 and status = 'paid'))::int
$$;

create function private.apply_free_deposit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Le verrou évite d'offrir trop de places quand deux créateurs déposent en même temps.
  perform 1 from public.settings for update;
  if private.free_left() > 0 and not exists (
    select 1 from public.deposits where creator_id = new.creator_id and status = 'paid'
  ) then new.fee_cents := 0; end if;
  return new;
end $$;
create trigger free_deposit before insert on public.deposits for each row execute function private.apply_free_deposit();

create or replace function public.submit_game(
  p_title text, p_description text, p_genre text, p_price_cents int, p_platform text, p_ai text[],
  p_cover_path text, p_file_path text, p_rights boolean, p_adult boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_size bigint; v_fee int; v_id uuid; v_studio text;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if p_rights is not true then raise exception 'rights_required'; end if;
  if p_adult is not true then raise exception 'adult_required'; end if;
  if p_price_cents is null or p_price_cents < 0
     or (p_price_cents > 0 and p_price_cents < (select min_price_cents from public.settings)) then raise exception 'price_too_low'; end if;
  if split_part(p_cover_path, '/', 1) <> v_uid::text or split_part(p_file_path, '/', 1) <> v_uid::text then
    raise exception 'file_missing'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'covers' and name = p_cover_path) then raise exception 'cover_missing'; end if;
  -- La taille vient du fichier réellement envoyé, jamais du navigateur.
  select (metadata->>'size')::bigint into v_size from storage.objects where bucket_id = 'game-files' and name = p_file_path;
  if v_size is null or v_size <= 0 then raise exception 'file_missing'; end if;
  v_fee := case when v_size <= 2::bigint * 1024^3 then 1000 when v_size <= 10::bigint * 1024^3 then 1500 else 2500 end;
  select display_name into v_studio from public.profiles where id = v_uid;
  insert into public.games (creator_id, studio, title, description, genre, price_cents, platform, ai, size_bytes, cover_path, file_path)
  values (v_uid, v_studio, btrim(p_title), btrim(p_description), p_genre, p_price_cents, btrim(p_platform), coalesce(p_ai, '{}'), v_size, p_cover_path, p_file_path)
  returning id into v_id;
  insert into public.deposits (game_id, creator_id, fee_cents) values (v_id, v_uid, v_fee);
  return v_id;
end $$;

-- Places restantes pour la personne connectée : 0 si elle a déjà déposé un jeu.
create function public.free_deposits_left() returns int
language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.deposits where creator_id = auth.uid() and status = 'paid') then 0 else private.free_left() end
$$;
revoke execute on function private.free_left(), private.apply_free_deposit(), public.free_deposits_left() from public, anon, authenticated;
grant execute on function public.free_deposits_left() to anon, authenticated;
