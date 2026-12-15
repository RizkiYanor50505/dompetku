-- Jalankan script ini sekali di Supabase -> SQL Editor -> New query -> Run

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  monthly_budget bigint not null default 1000000,
  goal_name text not null default 'Dana Darurat / Kebutuhan',
  goal_target bigint not null default 500000,
  goal_saved bigint not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  type text not null check (type in ('income', 'expense', 'transfer')),
  amount bigint not null check (amount > 0),
  category text,
  method text,
  from_method text,
  to_method text,
  date date not null,
  note text,
  created_at bigint not null
);

create index if not exists transactions_user_date_idx
  on public.transactions (user_id, date desc);

create table if not exists public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('receivable', 'debt')),
  person text not null,
  amount bigint not null check (amount > 0),
  note text,
  settled boolean not null default false,
  created_at bigint not null
);

create index if not exists debts_user_created_idx
  on public.debts (user_id, created_at desc);

alter table public.user_settings enable row level security;
alter table public.transactions enable row level security;
alter table public.debts enable row level security;

grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on table public.user_settings to authenticated, service_role;
grant select, insert, update, delete on table public.transactions to authenticated, service_role;
grant select, insert, update, delete on table public.debts to authenticated, service_role;

-- Kebijakan keamanan (RLS): tiap user hanya bisa akses datanya sendiri
drop policy if exists "user_settings_own" on public.user_settings;
create policy "user_settings_own" on public.user_settings
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "transactions_own" on public.transactions;
create policy "transactions_own" on public.transactions
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "debts_own" on public.debts;
create policy "debts_own" on public.debts
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Aktifkan Supabase Realtime agar perubahan antar perangkat sinkron otomatis tanpa refresh
do $$
begin
  alter publication supabase_realtime add table public.user_settings;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.transactions;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.debts;
exception when duplicate_object then null;
end $$;

-- Tabel penghubung Bot Telegram per akun
create table if not exists public.telegram_links (
  telegram_chat_id bigint primary key,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  telegram_username text,
  linked_at timestamptz not null default now()
);

create table if not exists public.telegram_link_codes (
  code text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null
);

create index if not exists telegram_link_codes_user_idx
  on public.telegram_link_codes (user_id);

alter table public.telegram_links enable row level security;
alter table public.telegram_link_codes enable row level security;

grant select, insert, delete on table public.telegram_links to authenticated, service_role;
grant select, insert, delete on table public.telegram_link_codes to authenticated, service_role;

drop policy if exists "telegram_links_own" on public.telegram_links;
create policy "telegram_links_own" on public.telegram_links
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "telegram_link_codes_own" on public.telegram_link_codes;
create policy "telegram_link_codes_own" on public.telegram_link_codes
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
