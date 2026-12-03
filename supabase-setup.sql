-- Run once in Supabase: SQL Editor > New query > paste > Run.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  created_at timestamptz not null default now(),
  constraint username_format check (username ~ '^[a-z0-9_]{3,20}$')
);
create unique index if not exists profiles_username_key on public.profiles (lower(username));
alter table public.profiles enable row level security;
drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select using (auth.uid() = id);

-- create the profile automatically when someone signs up
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username) values (new.id, coalesce(lower(new.raw_user_meta_data->>'username'), 'user_' || substr(new.id::text, 1, 8)));
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- used by the sign-in page: username -> email
create or replace function public.email_for_username(u text) returns text
language sql security definer set search_path = '' stable as $$
  select au.email::text from public.profiles p join auth.users au on au.id = p.id where p.username = lower(u)
$$;
-- used by the sign-up page: is the username free?
create or replace function public.username_taken(u text) returns boolean
language sql security definer set search_path = '' stable as $$
  select exists (select 1 from public.profiles where username = lower(u))
$$;
revoke all on function public.email_for_username(text), public.username_taken(text) from public;
grant execute on function public.email_for_username(text), public.username_taken(text) to anon, authenticated;


-- ===== v2: cloud sync, admin stats (safe to run more than once) =====
create table if not exists public.user_data (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null check (char_length(key) <= 40),
  value jsonb not null check (pg_column_size(value) <= 800000),
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.user_data enable row level security;
drop policy if exists "own data select" on public.user_data;
drop policy if exists "own data insert" on public.user_data;
drop policy if exists "own data update" on public.user_data;
drop policy if exists "own data delete" on public.user_data;
create policy "own data select" on public.user_data for select using (auth.uid() = user_id);
create policy "own data insert" on public.user_data for insert with check (auth.uid() = user_id);
create policy "own data update" on public.user_data for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own data delete" on public.user_data for delete using (auth.uid() = user_id);

create table if not exists public.app_admins (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.app_admins enable row level security;   -- no policies: only the function below can read it

create or replace function public.admin_stats() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.app_admins where user_id = auth.uid()) then raise exception 'not admin'; end if;
  return jsonb_build_object(
    'total', (select count(*) from public.profiles),
    'last7', (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'recent', (select coalesce(jsonb_agg(r), '[]'::jsonb) from (select username, created_at from public.profiles order by created_at desc limit 10) r));
end $$;
revoke all on function public.admin_stats() from public;
grant execute on function public.admin_stats() to authenticated;
-- To make yourself an admin, run once (replace YOUR_USERNAME):
--   insert into public.app_admins select id from public.profiles where username = 'YOUR_USERNAME' on conflict do nothing;


-- ===== v3: limits per user (safe to run more than once) =====
-- Only the nine known setting names can be stored, and each is capped at about 500 KB,
-- so one account can never fill the free database.
alter table public.user_data drop constraint if exists user_data_key_allowed;
alter table public.user_data add constraint user_data_key_allowed
  check (key in ('fxdraws','fxalerts','fxrules','fxplan','fxind','fxma','fxtheme','fxjournal','fxhist'));
alter table public.user_data drop constraint if exists user_data_value_check;
alter table public.user_data drop constraint if exists user_data_value_size;
alter table public.user_data add constraint user_data_value_size check (pg_column_size(value) <= 500000);
