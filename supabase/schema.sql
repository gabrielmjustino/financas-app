-- =============================================================
-- Finanças: esquema do banco
-- Rode este arquivo inteiro no Supabase: SQL Editor > New query > Run
-- Cada usuário só enxerga os próprios dados (Row Level Security).
-- =============================================================

create table if not exists public.settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  kind text not null default 'checking',
  initial_balance numeric(14,2) not null default 0,
  currency text not null default 'BRL',
  color text not null default '#1d4ed8',
  icon text not null default '🏦',
  include_in_total boolean not null default true,
  favorite boolean not null default false,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  brand text not null default 'visa',
  credit_limit numeric(14,2) not null default 0,
  closing_day int not null default 1,
  due_day int not null default 10,
  account_id uuid references public.accounts on delete set null,
  color text not null default '#7c3aed',
  is_default boolean not null default false,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  kind text not null check (kind in ('income','expense')),
  parent_id uuid references public.categories on delete cascade,
  color text not null default '#64748b',
  icon text not null default '🏷️',
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  color text not null default '#0ea5e9',
  created_at timestamptz not null default now()
);

create table if not exists public.recurrences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  type text not null,
  description text not null default '',
  amount numeric(14,2) not null,
  frequency text not null default 'monthly',
  start_date date not null,
  end_date date,
  skipped_dates jsonb not null default '[]'::jsonb,
  account_id uuid references public.accounts on delete cascade,
  to_account_id uuid references public.accounts on delete cascade,
  card_id uuid references public.cards on delete cascade,
  category_id uuid references public.categories on delete set null,
  tag_ids jsonb not null default '[]'::jsonb,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  type text not null check (type in ('income','expense','transfer','invoice_payment')),
  description text not null default '',
  amount numeric(14,2) not null,
  date date not null,
  paid boolean not null default true,
  account_id uuid references public.accounts on delete cascade,
  to_account_id uuid references public.accounts on delete cascade,
  card_id uuid references public.cards on delete cascade,
  invoice_month text,
  category_id uuid references public.categories on delete set null,
  tag_ids jsonb not null default '[]'::jsonb,
  notes text,
  recurrence_id uuid references public.recurrences on delete set null,
  installment_group uuid,
  installment_number int,
  installment_total int,
  ignored boolean not null default false,
  favorite boolean not null default false,
  reminder boolean not null default false,
  currency text,
  original_amount numeric(14,2),
  exchange_rate numeric(14,6),
  attachments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists transactions_user_date on public.transactions (user_id, date);
create unique index if not exists transactions_recurrence_date on public.transactions (recurrence_id, date) where recurrence_id is not null;

create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  category_id uuid references public.categories on delete cascade,
  month text,            -- 'YYYY-MM'; null = vale para todos os meses
  amount numeric(14,2) not null,
  created_at timestamptz not null default now()
);

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  target numeric(14,2) not null,
  deadline date,
  color text not null default '#16a34a',
  icon text not null default '🎯',
  done boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.goal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  goal_id uuid not null references public.goals on delete cascade,
  amount numeric(14,2) not null,   -- negativo = retirada
  date date not null,
  note text,
  created_at timestamptz not null default now()
);

-- ---------- Row Level Security ----------
do $$
declare t text;
begin
  foreach t in array array['settings','accounts','cards','categories','tags','recurrences','transactions','budgets','goals','goal_entries']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- ---------- Anexos (Storage) ----------
insert into storage.buckets (id, name, public)
values ('attachments', 'attachments', false)
on conflict (id) do nothing;

drop policy if exists "own attachments" on storage.objects;
create policy "own attachments" on storage.objects for all to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
