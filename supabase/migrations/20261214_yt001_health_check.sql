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
