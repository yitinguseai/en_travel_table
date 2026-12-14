-- YT001：解鎖嘗試限制與原子化結算儲存。可重複執行；不清除既有付款資料。
begin;
create table if not exists public.yt001_unlock_attempts (
  notebook_id uuid not null references public.yt001_notebooks(id) on delete cascade,
  client_key text not null,
  attempt_count integer not null default 0,
  window_started timestamptz not null default now(),
  primary key(notebook_id, client_key)
);
comment on table public.yt001_unlock_attempts is 'YT001｜密碼解鎖限流；僅保存雜湊識別，不保存密碼或原始 IP';
alter table public.yt001_unlock_attempts enable row level security;
revoke all on public.yt001_unlock_attempts from anon, authenticated;
grant select, insert, update, delete on public.yt001_unlock_attempts to service_role;

create or replace function public.yt001_allow_unlock_attempt(book_id uuid, client_key text)
returns boolean language plpgsql set search_path = '' as $fn$
declare attempts integer;
begin
  delete from public.yt001_unlock_attempts where window_started < now() - interval '1 day';
  insert into public.yt001_unlock_attempts as a(notebook_id, client_key, attempt_count, window_started)
  values(book_id, client_key, 1, now())
  on conflict on constraint yt001_unlock_attempts_pkey do update set
    attempt_count = case when a.window_started < now() - interval '15 minutes' then 1 else least(a.attempt_count + 1, 100) end,
    window_started = case when a.window_started < now() - interval '15 minutes' then now() else a.window_started end
  returning attempt_count into attempts;
  return attempts <= 5;
end;
$fn$;
revoke all on function public.yt001_allow_unlock_attempt(uuid,text) from public, anon, authenticated;
grant execute on function public.yt001_allow_unlock_attempt(uuid,text) to service_role;

create or replace function public.yt001_settlement_source(book_id uuid)
returns jsonb language sql stable set search_path = '' as $fn$
  select jsonb_build_object(
    'expenses', coalesce((select jsonb_agg(to_jsonb(e) || jsonb_build_object(
      'splits', coalesce((select jsonb_agg(to_jsonb(s) order by s.id) from public.yt001_expense_splits s where s.expense_id=e.id),'[]'::jsonb)
    ) order by e.id) from public.yt001_expenses e where e.notebook_id=book_id and e.visibility='shared'),'[]'::jsonb),
    'currencies', coalesce((select jsonb_agg(to_jsonb(c) order by c.code) from public.yt001_currencies c where c.notebook_id=book_id),'[]'::jsonb)
  );
$fn$;
revoke all on function public.yt001_settlement_source(uuid) from public, anon, authenticated;
grant execute on function public.yt001_settlement_source(uuid) to service_role;

create or replace function public.yt001_save_settlement(book_id uuid, proposed jsonb, expected_source jsonb)
returns setof public.yt001_settlement_items language plpgsql set search_path = '' as $fn$
declare existing jsonb; desired jsonb;
begin
  -- 同一記帳本同時儲存時排隊，讀取及刪除／寫入為同一交易。
  perform 1 from public.yt001_notebooks where id=book_id for update;
  if not found then raise exception 'YT001_NOT_FOUND'; end if;
  perform 1 from public.yt001_expenses where notebook_id=book_id order by id for update;
  perform 1 from public.yt001_expense_splits s join public.yt001_expenses e on e.id=s.expense_id where e.notebook_id=book_id order by s.id for update of s;
  perform 1 from public.yt001_currencies where notebook_id=book_id order by id for update;
  perform 1 from public.yt001_settlement_items where notebook_id=book_id order by id for update;
  if public.yt001_settlement_source(book_id) is distinct from expected_source then raise exception 'YT001_SOURCE_CHANGED'; end if;
  if jsonb_typeof(proposed) <> 'array' then raise exception 'YT001_INVALID_TRANSFERS'; end if;
  if exists(select 1 from jsonb_array_elements(proposed) t where
    coalesce(t->>'from_member','')='' or coalesce(t->>'to_member','')='' or
    t->>'from_member'=t->>'to_member' or coalesce(t->>'currency','')='' or
    jsonb_typeof(t->'amount') is distinct from 'number' or (t->>'amount')::numeric <= 0
  ) then raise exception 'YT001_INVALID_TRANSFERS'; end if;
  if exists(select 1 from jsonb_array_elements(proposed) t group by t->>'from_member',t->>'to_member',t->>'currency' having count(*)>1) then raise exception 'YT001_INVALID_TRANSFERS'; end if;
  -- 舊的重複列只回報，不自動刪除或猜測合併金額。
  if exists(select 1 from public.yt001_settlement_items where notebook_id=book_id group by from_member,to_member,currency having count(*)>1) then raise exception 'YT001_EXISTING_DUPLICATES'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('from_member',from_member,'to_member',to_member,'currency',currency,'amount',amount) order by from_member,to_member,currency),'[]'::jsonb)
    into existing from public.yt001_settlement_items where notebook_id=book_id;
  select coalesce(jsonb_agg(jsonb_build_object('from_member',t->>'from_member','to_member',t->>'to_member','currency',t->>'currency','amount',(t->>'amount')::numeric) order by t->>'from_member',t->>'to_member',t->>'currency'),'[]'::jsonb)
    into desired from jsonb_array_elements(proposed) t;
  if existing = desired then
    return query select * from public.yt001_settlement_items where notebook_id=book_id order by id;
    return;
  end if;
  if exists(select 1 from public.yt001_settlement_items where notebook_id=book_id and (status <> 'unpaid' or proof_url is not null)) then raise exception 'YT001_PAYMENTS_PROTECTED'; end if;
  delete from public.yt001_settlement_items where notebook_id=book_id;
  return query insert into public.yt001_settlement_items(notebook_id,from_member,to_member,amount,currency,status)
    select book_id,t->>'from_member',t->>'to_member',(t->>'amount')::numeric,t->>'currency','unpaid' from jsonb_array_elements(proposed) t returning *;
end;
$fn$;
revoke all on function public.yt001_save_settlement(uuid,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.yt001_save_settlement(uuid,jsonb,jsonb) to service_role;
commit;
