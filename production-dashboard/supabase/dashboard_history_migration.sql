-- 팀 데이터 자동 백업 기록
-- 팀 데이터(dashboard_state의 'main' 한 줄)가 저장될 때 바뀌기 전 내용을 dashboard_state_history에 남깁니다.
-- 운영 DB에는 자동 실행되지 않습니다. Supabase SQL Editor에서 전체를 붙여넣어 한 번 실행하세요. 여러 번 실행해도 안전합니다.
--
-- 언제 남기나
--   1) 마지막 백업 뒤 60분이 지난 첫 저장 (평소: 최대 1시간 치 수정만 잃음)
--   2) 영상·업무·할 일·일정·방송실 일정·게시글·담당자 수가 한 번에 5개 이상 또는 20% 이상 줄어든 저장 (대량 삭제 직전 상태)
--   3) 팀 데이터 줄 자체를 지울 때
--   4) 백업으로 되돌리기 직전 (되돌리기도 다시 되돌릴 수 있음)
-- 얼마나 보관하나
--   최근 7일은 전부, 8~30일 전은 하루 첫 백업 1개씩, 30일이 지나면 삭제합니다.
--
-- 사용법 (Supabase SQL Editor에서 실행. 앱에서는 승인된 관리자만 부를 수 있습니다)
--   백업 목록:   select * from public.list_dashboard_history(50);
--   되돌리기:    select public.restore_dashboard_state(<백업 id>);
--   되돌린 뒤에는 열려 있는 모든 대시보드 화면을 새로고침하세요.

create table if not exists public.dashboard_state_history (
  id bigserial primary key,
  state_id text not null,
  data jsonb not null,
  state_updated_at timestamptz,
  saved_at timestamptz not null default now(),
  saved_by uuid,
  reason text not null check (reason in ('hourly', 'shrink', 'delete', 'before-restore')),
  item_count integer not null default 0
);

create index if not exists dashboard_state_history_state_saved_idx
  on public.dashboard_state_history (state_id, saved_at desc);

-- 백업은 아래 보안 함수로만 다룹니다. 브라우저에서 표를 직접 읽거나 고칠 수 없습니다.
alter table public.dashboard_state_history enable row level security;
revoke all on public.dashboard_state_history from anon, authenticated;
revoke all on sequence public.dashboard_state_history_id_seq from anon, authenticated;

create or replace function public.dashboard_item_count(p_data jsonb)
returns integer
language sql
immutable
set search_path = public, pg_temp
as $$
  select coalesce(sum(
    case when jsonb_typeof(p_data -> key) = 'array' then jsonb_array_length(p_data -> key) else 0 end
  ), 0)::integer
  from unnest(array['projects', 'works', 'tasks', 'schedules', 'staffEvents', 'boardPosts', 'owners']) as key;
$$;

create or replace function public.snapshot_dashboard_state()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text;
  v_old_count integer;
  v_new_count integer;
begin
  if old.id <> 'main' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  v_old_count := public.dashboard_item_count(old.data);

  if tg_op = 'DELETE' then
    v_reason := 'delete';
  elsif current_setting('app.dashboard_history_reason', true) = 'restore' then
    v_reason := 'before-restore';
  else
    v_new_count := public.dashboard_item_count(new.data);
    if v_old_count - v_new_count >= 5
       or (v_old_count >= 5 and v_new_count < v_old_count * 0.8) then
      v_reason := 'shrink';
    elsif not exists (
      select 1 from public.dashboard_state_history
      where state_id = old.id and saved_at > now() - interval '60 minutes'
    ) then
      v_reason := 'hourly';
    end if;
  end if;

  if v_reason is not null then
    insert into public.dashboard_state_history (state_id, data, state_updated_at, saved_by, reason, item_count)
    values (old.id, old.data, old.updated_at, auth.uid(), v_reason, v_old_count);

    -- 보관 기간 정리: 30일 지난 것 삭제, 8~30일 전은 하루 첫 백업만 남김
    delete from public.dashboard_state_history
    where state_id = old.id and saved_at < now() - interval '30 days';
    delete from public.dashboard_state_history h
    where h.state_id = old.id
      and h.saved_at < now() - interval '7 days'
      and exists (
        select 1 from public.dashboard_state_history earlier
        where earlier.state_id = h.state_id
          and earlier.saved_at < h.saved_at
          and (earlier.saved_at at time zone 'Asia/Seoul')::date = (h.saved_at at time zone 'Asia/Seoul')::date
      );
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

revoke all on function public.snapshot_dashboard_state() from public, anon, authenticated;

drop trigger if exists dashboard_state_history_snapshot on public.dashboard_state;
create trigger dashboard_state_history_snapshot
before update or delete on public.dashboard_state
for each row execute function public.snapshot_dashboard_state();

-- 관리자: 백업 목록 (본문 제외, 최근 순)
create or replace function public.list_dashboard_history(p_limit integer default 50)
returns table (
  id bigint,
  saved_at timestamptz,
  reason text,
  item_count integer,
  saved_by_name text,
  size_kb integer
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null and not public.is_admin_user() then
    raise exception 'admin required';
  end if;
  return query
  select h.id, h.saved_at, h.reason, h.item_count,
         coalesce(p.name, p.email, case when h.saved_by is null then '서버' else '알 수 없음' end),
         (pg_column_size(h.data) / 1024)::integer
  from public.dashboard_state_history h
  left join public.profiles p on p.id = h.saved_by
  where h.state_id = 'main'
  order by h.saved_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 500));
end;
$$;

-- 관리자: 백업으로 되돌리기. 되돌리기 직전 상태도 'before-restore'로 남습니다.
create or replace function public.restore_dashboard_state(p_history_id bigint)
returns timestamptz
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_data jsonb;
  v_updated_at timestamptz;
begin
  if auth.uid() is not null and not public.is_admin_user() then
    raise exception 'admin required';
  end if;

  select data into v_data
  from public.dashboard_state_history
  where id = p_history_id and state_id = 'main';
  if not found then
    raise exception 'history not found';
  end if;

  perform set_config('app.dashboard_history_reason', 'restore', true);
  update public.dashboard_state
  set data = v_data, updated_at = now()
  where id = 'main'
  returning updated_at into v_updated_at;
  perform set_config('app.dashboard_history_reason', '', true);

  if v_updated_at is null then
    insert into public.dashboard_state (id, data, updated_at)
    values ('main', v_data, now())
    returning updated_at into v_updated_at;
  end if;
  return v_updated_at;
end;
$$;

revoke all on function public.list_dashboard_history(integer) from public, anon;
revoke all on function public.restore_dashboard_state(bigint) from public, anon;
grant execute on function public.list_dashboard_history(integer) to authenticated;
grant execute on function public.restore_dashboard_state(bigint) to authenticated;

-- 관리자용 직접 조회 (SQL Editor는 로그인 사용자가 없으므로 위 두 함수를 그대로 쓸 수 있습니다)
-- select * from public.list_dashboard_history(50);
-- select public.restore_dashboard_state(123);
-- 백업 저장 용량 확인:
-- select pg_size_pretty(pg_total_relation_size('public.dashboard_state_history'));

-- Rollback (필요할 때만 수동 실행)
-- drop trigger if exists dashboard_state_history_snapshot on public.dashboard_state;
-- drop function if exists public.restore_dashboard_state(bigint);
-- drop function if exists public.list_dashboard_history(integer);
-- drop function if exists public.snapshot_dashboard_state();
-- drop function if exists public.dashboard_item_count(jsonb);
-- drop table if exists public.dashboard_state_history;
