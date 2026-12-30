-- Comptes ------------------------------------------------------------------
create function private.new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_name text := left(btrim(coalesce(new.raw_user_meta_data->>'display_name', '')), 40);
begin
  insert into public.profiles (id, display_name)
  values (new.id, case when char_length(v_name) >= 2 then v_name else 'Joueur' end);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.new_user();

create function public.am_i_admin() returns boolean
language sql stable security invoker set search_path = '' as $$ select private.is_admin() $$;

-- Dépôt d'un jeu -------------------------------------------------------------
create function public.submit_game(
  p_title text, p_description text, p_genre text, p_price_cents int, p_platform text, p_ai text[],
  p_cover_path text, p_file_path text, p_rights boolean, p_adult boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_size bigint; v_fee int; v_id uuid; v_free int; v_studio text;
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
  -- Le verrou évite d'offrir trop de dépôts quand deux créateurs déposent en même temps.
  select free_deposits into v_free from public.settings for update;
  if (select count(*) from public.deposits where fee_cents = 0) < v_free then v_fee := 0; end if;
  select display_name into v_studio from public.profiles where id = v_uid;
  insert into public.games (creator_id, studio, title, description, genre, price_cents, platform, ai, size_bytes, cover_path, file_path)
  values (v_uid, v_studio, btrim(p_title), btrim(p_description), p_genre, p_price_cents, btrim(p_platform), coalesce(p_ai, '{}'), v_size, p_cover_path, p_file_path)
  returning id into v_id;
  insert into public.deposits (game_id, creator_id, fee_cents) values (v_id, v_uid, v_fee);
  return v_id;
end $$;

create function public.update_game(p_game uuid, p_price_cents int, p_description text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_price_cents is null or p_price_cents < 0
     or (p_price_cents > 0 and p_price_cents < (select min_price_cents from public.settings)) then raise exception 'price_too_low'; end if;
  update public.games set price_cents = p_price_cents, description = btrim(p_description)
  where id = p_game and creator_id = auth.uid() and status <> 'rejected';
  if not found then raise exception 'not_found'; end if;
end $$;

create function public.set_game_listed(p_game uuid, p_listed boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.games set status = case when p_listed then 'published' else 'withdrawn' end
  where id = p_game and creator_id = auth.uid() and status = case when p_listed then 'withdrawn' else 'published' end;
  if not found then raise exception 'not_found'; end if;
end $$;

-- Achat simulé -----------------------------------------------------------------
create function public.checkout_test(p_games uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); s public.settings; v_ids uuid[]; v_total int; v_fee int; v_order uuid;
  g record; v_cum int := 0; v_share int; v_com int;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select * into s from public.settings;
  select array_agg(distinct x) into v_ids from unnest(p_games) x;
  if v_ids is null then raise exception 'cart_empty'; end if;
  perform 1 from public.games where id = any(v_ids) order by id for update;
  if (select count(*) from public.games where id = any(v_ids) and status = 'published') <> cardinality(v_ids) then raise exception 'game_unavailable'; end if;
  if exists (select 1 from public.games where id = any(v_ids) and creator_id = v_uid) then raise exception 'own_game'; end if;
  if exists (select 1 from public.order_items where buyer_id = v_uid and game_id = any(v_ids) and status <> 'refunded') then raise exception 'already_owned'; end if;
  select sum(price_cents) into v_total from public.games where id = any(v_ids);
  if v_total > 0 and v_total < s.min_basket_cents then raise exception 'min_basket'; end if;
  v_fee := case when v_total = 0 then 0 else round(v_total * s.card_fee_bps / 10000.0) + s.card_fee_fixed_cents end;
  insert into public.orders (buyer_id, total_cents) values (v_uid, v_total) returning id into v_order;
  for g in select id, price_cents from public.games where id = any(v_ids) order by id loop
    -- Les frais du paiement sont partagés au prorata, au centime près.
    v_share := case when v_total = 0 then 0
      else round(v_fee::numeric * (v_cum + g.price_cents) / v_total) - round(v_fee::numeric * v_cum / v_total) end;
    v_cum := v_cum + g.price_cents;
    v_com := round(g.price_cents * s.commission_bps / 10000.0);
    insert into public.order_items (order_id, buyer_id, game_id, price_cents, commission_cents, card_fee_cents, creator_cents)
    values (v_order, v_uid, g.id, g.price_cents, v_com, v_share, g.price_cents - v_com - v_share);
  end loop;
  update public.games set sales_count = sales_count + 1 where id = any(v_ids);
  return v_order;
end $$;

-- Le premier téléchargement met fin au droit de rétractation, avec l'accord exprès du client.
create function public.start_download(p_item uuid, p_waiver boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare i public.order_items; v_path text;
begin
  select * into i from public.order_items where id = p_item and buyer_id = auth.uid() for update;
  if i.id is null or i.status = 'refunded' then raise exception 'not_found'; end if;
  if i.first_downloaded_at is null then
    if i.price_cents > 0 and p_waiver is not true then raise exception 'waiver_required'; end if;
    update public.order_items set first_downloaded_at = now(),
      withdrawal_waived_at = case when i.price_cents > 0 then now() end where id = i.id;
  end if;
  select file_path into v_path from public.games where id = i.game_id;
  return v_path;
end $$;

create function public.request_refund(p_item uuid, p_reason text) returns text
language plpgsql security definer set search_path = '' as $$
declare i public.order_items;
begin
  select * into i from public.order_items where id = p_item and buyer_id = auth.uid() for update;
  if i.id is null or i.status <> 'paid' or i.price_cents = 0 then raise exception 'not_found'; end if;
  if i.first_downloaded_at is null and i.created_at > now() - interval '14 days' then
    update public.order_items set status = 'refunded', refunded_at = now(), refund_reason = 'Rétractation' where id = i.id;
    update public.games set sales_count = greatest(sales_count - 1, 0) where id = i.game_id;
    return 'refunded';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 10 then raise exception 'reason_required'; end if;
  update public.order_items set status = 'refund_requested', refund_reason = left(btrim(p_reason), 1000) where id = i.id;
  return 'refund_requested';
end $$;

-- Gains du créateur, sans rien révéler des acheteurs.
create function public.my_sales() returns table (game_id uuid, sold bigint, creator_cents bigint)
language sql stable security definer set search_path = '' as $$
  select g.id, count(i.id), coalesce(sum(i.creator_cents), 0)
  from public.games g left join public.order_items i on i.game_id = g.id and i.status <> 'refunded'
  where g.creator_id = auth.uid() group by g.id
$$;

-- Signalement (ouvert à tous) et modération ----------------------------------------
create function public.report_game(p_game uuid, p_name text, p_email text, p_details text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.games where id = p_game and status in ('published','upcoming')) then raise exception 'not_found'; end if;
  if (select count(*) from public.reports where game_id = p_game and created_at > now() - interval '1 hour') >= 20 then raise exception 'too_many'; end if;
  insert into public.reports (game_id, reporter_name, reporter_email, details) values (p_game, btrim(p_name), btrim(p_email), btrim(p_details));
end $$;

create function public.review_game(p_game uuid, p_approve boolean, p_reason text, p_keep_deposit boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare v_status text;
begin
  if not private.is_admin() then raise exception 'not_allowed'; end if;
  select status into v_status from public.games where id = p_game for update;
  if v_status is null then raise exception 'not_found'; end if;
  if p_approve then
    if v_status not in ('pending','rejected') then raise exception 'not_found'; end if;
    update public.games set status = 'published', rejection_reason = null, published_at = coalesce(published_at, now()) where id = p_game;
  else
    if char_length(btrim(coalesce(p_reason, ''))) < 10 then raise exception 'reason_required'; end if;
    update public.games set status = 'rejected', rejection_reason = btrim(p_reason) where id = p_game;
    if v_status = 'pending' and p_keep_deposit is not true then
      update public.deposits set status = 'refunded' where game_id = p_game; end if;
  end if;
end $$;

create function public.resolve_refund(p_item uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_game uuid;
begin
  if not private.is_admin() then raise exception 'not_allowed'; end if;
  update public.order_items set status = case when p_accept then 'refunded' else 'paid' end,
    refunded_at = case when p_accept then now() end
  where id = p_item and status = 'refund_requested' returning game_id into v_game;
  if v_game is null then raise exception 'not_found'; end if;
  if p_accept then update public.games set sales_count = greatest(sales_count - 1, 0) where id = v_game; end if;
end $$;

create function public.close_report(p_report uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_allowed'; end if;
  update public.reports set status = 'closed' where id = p_report;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_admin() to authenticated;
grant execute on function public.am_i_admin(), public.submit_game(text,text,text,int,text,text[],text,text,boolean,boolean),
  public.update_game(uuid,int,text), public.set_game_listed(uuid,boolean), public.checkout_test(uuid[]),
  public.start_download(uuid,boolean), public.request_refund(uuid,text), public.my_sales(),
  public.review_game(uuid,boolean,text,boolean), public.resolve_refund(uuid,boolean), public.close_report(uuid) to authenticated;
grant execute on function public.report_game(uuid,text,text,text) to anon, authenticated;

