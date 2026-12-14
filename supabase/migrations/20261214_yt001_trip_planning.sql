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
