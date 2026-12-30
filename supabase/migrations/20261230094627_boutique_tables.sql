-- Boutique IA Games Shop, mode test. Tous les montants sont en centimes.
-- Les écritures passent par des fonctions : le navigateur ne fixe jamais un prix, une commission ou un statut.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

create table public.settings (
  id boolean primary key default true check (id),
  min_price_cents int not null default 100,
  min_basket_cents int not null default 300,
  payout_threshold_cents int not null default 2500,
  commission_bps int not null default 1000,
  card_fee_bps int not null default 150,
  card_fee_fixed_cents int not null default 25,
  free_deposits int not null default 0
);
insert into public.settings default values;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 40),
  created_at timestamptz not null default now()
);

create table private.admins (user_id uuid primary key references auth.users on delete cascade);

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from private.admins where user_id = (select auth.uid())) $$;

create table public.games (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid references auth.users on delete set null,
  studio text not null,
  title text not null check (char_length(title) between 2 and 50),
  description text not null check (char_length(description) between 20 and 600),
  genre text not null check (genre in ('Action','Aventure','Course','Gestion','Jeu de rôle','Réflexion')),
  price_cents int not null check (price_cents = 0 or price_cents between 100 and 10000),
  platform text not null check (char_length(platform) between 3 and 60),
  ai text[] not null default '{}' check (ai <@ array['Images','Code','Musique','Textes','Voix']),
  size_bytes bigint not null check (size_bytes > 0),
  cover_path text not null,
  file_path text unique,
  status text not null default 'pending' check (status in ('pending','published','rejected','withdrawn','upcoming')),
  rejection_reason text,
  release_text text,
  showcase_rank int,
  demo boolean not null default false,
  sales_count int not null default 0,
  created_at timestamptz not null default now(),
  published_at timestamptz
);
create index games_creator_idx on public.games (creator_id);
create index games_status_idx on public.games (status, published_at desc);

create table public.deposits (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games on delete cascade,
  creator_id uuid references auth.users on delete set null,
  fee_cents int not null check (fee_cents >= 0),
  provider text not null default 'test' check (provider in ('test')),
  status text not null default 'paid' check (status in ('paid','refunded')),
  created_at timestamptz not null default now()
);
create index deposits_game_idx on public.deposits (game_id);
create index deposits_creator_idx on public.deposits (creator_id);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid references auth.users on delete set null,
  total_cents int not null check (total_cents >= 0),
  provider text not null default 'test' check (provider in ('test')),
  created_at timestamptz not null default now()
);
create index orders_buyer_idx on public.orders (buyer_id);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  buyer_id uuid references auth.users on delete set null,
  game_id uuid not null references public.games on delete restrict,
  price_cents int not null,
  commission_cents int not null,
  card_fee_cents int not null,
  creator_cents int not null,
  status text not null default 'paid' check (status in ('paid','refund_requested','refunded')),
  refund_reason text,
  refunded_at timestamptz,
  withdrawal_waived_at timestamptz,
  first_downloaded_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index order_items_one_owner on public.order_items (buyer_id, game_id) where status <> 'refunded';
create index order_items_order_idx on public.order_items (order_id);
create index order_items_game_idx on public.order_items (game_id);

create table public.release_alerts (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  game_id uuid not null references public.games on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, game_id)
);
create index release_alerts_game_idx on public.release_alerts (game_id);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games on delete cascade,
  reporter_name text not null check (char_length(reporter_name) between 2 and 80),
  reporter_email text not null check (char_length(reporter_email) between 5 and 200 and position('@' in reporter_email) > 1),
  details text not null check (char_length(details) between 10 and 2000),
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now()
);
create index reports_game_idx on public.reports (game_id);

-- Lecture ------------------------------------------------------------------
alter table public.settings enable row level security;
alter table public.profiles enable row level security;
alter table public.games enable row level security;
alter table public.deposits enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.release_alerts enable row level security;
alter table public.reports enable row level security;
alter table private.admins enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant select on public.settings, public.games to anon, authenticated;
grant select on public.profiles, public.deposits, public.orders, public.order_items, public.reports to authenticated;
grant select, insert, delete on public.release_alerts to authenticated;

create policy "réglages visibles" on public.settings for select to anon, authenticated using (true);
create policy "son profil" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "catalogue" on public.games for select to anon using (status in ('published','upcoming'));
create policy "catalogue, ses jeux et ses achats" on public.games for select to authenticated using (
  status in ('published','upcoming')
  or creator_id = (select auth.uid())
  or exists (select 1 from public.order_items i where i.game_id = games.id and i.buyer_id = (select auth.uid()))
  or (select private.is_admin())
);
create policy "ses dépôts" on public.deposits for select to authenticated
  using (creator_id = (select auth.uid()) or (select private.is_admin()));
create policy "ses commandes" on public.orders for select to authenticated using (buyer_id = (select auth.uid()));
create policy "ses achats" on public.order_items for select to authenticated
  using (buyer_id = (select auth.uid()) or (select private.is_admin()));
create policy "signalements pour la modération" on public.reports for select to authenticated using ((select private.is_admin()));
create policy "voir ses alertes" on public.release_alerts for select to authenticated using (user_id = (select auth.uid()));
create policy "ajouter une alerte" on public.release_alerts for insert to authenticated with check (user_id = (select auth.uid()));
create policy "retirer une alerte" on public.release_alerts for delete to authenticated using (user_id = (select auth.uid()));

