-- Run this in Supabase SQL Editor
-- Project code: YT001
-- Project: yitinguseai/en_travel_table（旅行分帳）
-- All tables use the yt001_ prefix. Run once in an empty database.

create extension if not exists "uuid-ossp";

create table yt001_notebooks (
  id uuid primary key default uuid_generate_v4(),
  title text not null,
  creator_email text not null,
  password_hash text,
  is_closed boolean not null default false,
  created_at timestamptz not null default now(),
  last_accessed_at timestamptz not null default now()
);

create table yt001_members (
  id uuid primary key default uuid_generate_v4(),
  notebook_id uuid not null references yt001_notebooks(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique(notebook_id, name)
);

create table yt001_currencies (
  id uuid primary key default uuid_generate_v4(),
  notebook_id uuid not null references yt001_notebooks(id) on delete cascade,
  code text not null,
  exchange_rate numeric,
  base_currency text,
  decimal_places integer not null default 2,
  unique(notebook_id, code)
);

create table yt001_expenses (
  id uuid primary key default uuid_generate_v4(),
  notebook_id uuid not null references yt001_notebooks(id) on delete cascade,
  title text not null,
  date date not null,
  amount numeric not null,
  currency text not null,
  payer text not null,
  split_method text not null check (split_method in ('equal', 'custom', 'ratio')),
  notes text,
  receipt_url text,
  visibility text not null default 'shared' check (visibility in ('private', 'shared')),
  created_by text not null,
  created_at timestamptz not null default now()
);

create table yt001_expense_splits (
  id uuid primary key default uuid_generate_v4(),
  expense_id uuid not null references yt001_expenses(id) on delete cascade,
  member_name text not null,
  amount numeric not null,
  ratio numeric
);

create table yt001_settlement_items (
  id uuid primary key default uuid_generate_v4(),
  notebook_id uuid not null references yt001_notebooks(id) on delete cascade,
  from_member text not null,
  to_member text not null,
  amount numeric not null,
  currency text not null,
  status text not null default 'unpaid' check (status in ('unpaid', 'paid', 'confirmed')),
  proof_url text,
  original_amounts jsonb
);

create table yt001_collection_info (
  id uuid primary key default uuid_generate_v4(),
  notebook_id uuid not null references yt001_notebooks(id) on delete cascade,
  member_name text not null,
  account_info text,
  qr_code_url text,
  notes text,
  unique(notebook_id, member_name)
);

-- 專案識別、資料表保護與網站後端權限
comment on table public.yt001_notebooks is 'YT001｜專案：yitinguseai/en_travel_table｜旅行分帳｜旅行記帳本';
alter table public.yt001_notebooks enable row level security;
comment on table public.yt001_members is 'YT001｜專案：yitinguseai/en_travel_table｜旅行分帳｜記帳本成員';
alter table public.yt001_members enable row level security;
comment on table public.yt001_currencies is 'YT001｜專案：yitinguseai/en_travel_table｜旅行分帳｜幣別與匯率';
alter table public.yt001_currencies enable row level security;
comment on table public.yt001_expenses is 'YT001｜專案：yitinguseai/en_travel_table｜旅行分帳｜支出紀錄';
alter table public.yt001_expenses enable row level security;
comment on table public.yt001_expense_splits is 'YT001｜專案：yitinguseai/en_travel_table｜旅行分帳｜支出分攤明細';
alter table public.yt001_expense_splits enable row level security;
comment on table public.yt001_settlement_items is 'YT001｜專案：yitinguseai/en_travel_table｜旅行分帳｜結算與匯款狀態';
alter table public.yt001_settlement_items enable row level security;
comment on table public.yt001_collection_info is 'YT001｜專案：yitinguseai/en_travel_table｜旅行分帳｜收款帳號與 QR Code';
alter table public.yt001_collection_info enable row level security;

grant usage on schema public to service_role;
grant select, insert, update, delete on table
  public.yt001_notebooks,
  public.yt001_members,
  public.yt001_currencies,
  public.yt001_expenses,
  public.yt001_expense_splits,
  public.yt001_settlement_items,
  public.yt001_collection_info
to service_role;

-- Storage buckets (create in Supabase dashboard > Storage)
-- All three buckets: file size limit 2 MB, allowed MIME types image/*
-- bucket: yt001-receipts    (public: true)
-- bucket: yt001-proofs      (public: true)
-- bucket: yt001-qrcodes     (public: true)

-- ============================================================
-- Migration: run in Supabase SQL Editor for existing databases
-- ============================================================
-- alter table yt001_notebooks
--   add column if not exists last_accessed_at timestamptz not null default now();
-- alter table yt001_notebooks drop column if exists expires_at;

-- ============================================================
-- Auto-delete inactive notebooks (14 days)
-- yiting.useai@gmail.com 建立的記帳本永久保留（不分大小寫、忽略頭尾空白）。
-- Enable pg_cron: Supabase dashboard > Database > Extensions > pg_cron
-- Then run:
-- ============================================================
-- select cron.schedule(
--   'yt001-cleanup-inactive-notebooks',
--   '0 2 * * *',
--   $$
--     delete from yt001_notebooks
--     where last_accessed_at < now() - interval '14 days'
--       and lower(btrim(creator_email)) <> 'yiting.useai@gmail.com';
--   $$
-- );

-- 公開唯讀健康檢查（不包含帳目）
-- YT001 健康檢查：可重複執行，不讀寫或刪除任何帳目。
begin;

create table if not exists public.yt001_health_check (
  project_code text primary key check (project_code = 'YT001'),
  status text not null check (status = 'ok')
);
comment on table public.yt001_health_check is
  'YT001｜旅行分帳｜公開唯讀健康檢查；不得存放帳目或私密資訊';

alter table public.yt001_health_check enable row level security;
revoke all on table public.yt001_health_check from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on table public.yt001_health_check to anon, authenticated;

drop policy if exists yt001_health_check_public_read on public.yt001_health_check;
create policy yt001_health_check_public_read
  on public.yt001_health_check for select to anon, authenticated
  using (project_code = 'YT001');

insert into public.yt001_health_check (project_code, status)
values ('YT001', 'ok')
on conflict (project_code) do nothing;

commit;

-- YT001 航班與行前清單
-- YT001：航班／飯店資訊及每本記帳本獨立的 Checklist。
-- 可重複執行；預設清單只初始化一次，不重建使用者已刪除的項目。
begin;
alter table public.yt001_notebooks add column if not exists checklist_seeded boolean not null default false;

create table if not exists public.yt001_flights (
  id uuid primary key default gen_random_uuid(),
  notebook_id uuid not null references public.yt001_notebooks(id) on delete cascade,
  person_name text not null check (length(btrim(person_name)) between 1 and 80),
  departure_at timestamp without time zone not null,
  departure_airport text not null check (length(btrim(departure_airport)) between 1 and 120),
  return_at timestamp without time zone,
  return_airport text not null default '' check (length(return_airport) <= 120),
  hotel text not null default '' check (length(hotel) <= 200),
  created_at timestamptz not null default now(),
  check ((return_at is null and return_airport = '') or (return_at is not null and length(btrim(return_airport)) > 0))
);
create index if not exists yt001_flights_notebook_idx on public.yt001_flights(notebook_id);
comment on table public.yt001_flights is 'YT001｜旅行分帳｜成員去回程航班及居住飯店；日期時間為機場當地時間';

create table if not exists public.yt001_checklist_items (
  id uuid primary key default gen_random_uuid(),
  notebook_id uuid not null references public.yt001_notebooks(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 200),
  is_completed boolean not null default false,
  sort_order integer not null default 1000,
  created_at timestamptz not null default now()
);
create index if not exists yt001_checklist_notebook_idx on public.yt001_checklist_items(notebook_id);
comment on table public.yt001_checklist_items is 'YT001｜旅行分帳｜行前 Checklist（每本記帳本共用，非每位成員各一份）';

alter table public.yt001_flights enable row level security;
alter table public.yt001_checklist_items enable row level security;
revoke all on public.yt001_flights, public.yt001_checklist_items from anon, authenticated;
grant select, insert, update, delete on public.yt001_flights, public.yt001_checklist_items to service_role;

create or replace function public.yt001_seed_checklist(target_id uuid)
returns void language plpgsql set search_path = '' as $function$
begin
  perform 1 from public.yt001_notebooks where id = target_id and not checklist_seeded for update;
  if not found then return; end if;
  insert into public.yt001_checklist_items(notebook_id, title, sort_order)
  select target_id, item, position::integer from unnest(array[
    '確認護照有效期限與入境文件（含簽證）',
    '確認機票與航班資訊（含行李額度、線上選位）',
    '購買旅遊保險（旅平險及不便險）',
    '攜帶個人證件（護照／台胞證／身分證／健保卡）',
    '確認住宿訂房資料',
    '準備上網 eSIM／SIM 卡',
    '整理衣物與行李',
    '攜帶充電器＋攜帶充電線（手機／手錶）',
    '準備萬用轉接頭',
    '準備現金與信用卡',
    '攜帶個人常備藥品',
    '準備盥洗用品'
  ]) with ordinality as defaults(item, position);
  update public.yt001_notebooks set checklist_seeded = true where id = target_id;
end;
$function$;
revoke all on function public.yt001_seed_checklist(uuid) from public, anon, authenticated;
grant execute on function public.yt001_seed_checklist(uuid) to service_role;

create or replace function public.yt001_initialize_notebook_checklist()
returns trigger language plpgsql set search_path = '' as $function$
begin
  perform public.yt001_seed_checklist(new.id);
  return new;
end;
$function$;
revoke all on function public.yt001_initialize_notebook_checklist() from public, anon, authenticated;
drop trigger if exists yt001_notebook_checklist_defaults on public.yt001_notebooks;
create trigger yt001_notebook_checklist_defaults after insert on public.yt001_notebooks
  for each row execute function public.yt001_initialize_notebook_checklist();
select public.yt001_seed_checklist(id) from public.yt001_notebooks where not checklist_seeded;
commit;
