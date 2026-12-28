-- 한 트랜잭션에서 적용합니다. 운영 적용 전 기존 정책과 함수 정의를 보관하세요.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';
-- 여러 번 실행해도 안전합니다.
--
-- 팀 데이터는 dashboard_state의 'main' 한 줄(큰 JSON)에 들어 있어서, 저장할 때 바뀌기 전(old)과 후(new)를 비교합니다.
-- 관리자가 아닌 사람이 관리자 전용 부분이나 남의 글을 바꾸면 저장을 거절하지 않고 그 부분만 원래대로 되돌립니다.
-- (거절하면 그 사람의 다른 정상 수정까지 저장되지 않기 때문입니다.)
--
--   관리자만: 드롭다운 항목(options)·색(optionColors)·담당자 슬롯과 계정 연결(owners)·텔레그램 브리핑(telegramDigest)
--            ·방송실 예약 공지(studioTelegram)·월말보고 지시문(monthlyReport)
--   본인만:   계정 정보(users)의 자기 항목(역할·승인 상태는 profiles 표 값으로 고정)
--   작성자만: 게시글·댓글(내 댓글을 지울 때 달린 답글 삭제는 허용), 영상·업무 관리기록(예전 기록 중 작성자 정보가 없는 것은 그대로 둠)
--            게시글을 읽으면 남는 조회 기록(viewUserIds, viewLogs)은 누구나 남길 수 있음
--            공지 지정(isNotice 등)은 관리자만
--   담당자만: 업무의 할 일은 그 할 일이나 업무의 담당자 슬롯에 연결된 계정만 수정·삭제(새로 추가는 누구나)
--   새로 만든 게시글·댓글·관리기록의 작성자는 저장한 사람으로 고정
--   'main' 말고 다른 줄(텔레그램 전송 기록 등)은 관리자만 쓰기
--
-- 관리자, 서버(텔레그램 예약 전송 등 비밀 키 사용), SQL Editor는 제한 없이 그대로 저장됩니다.

-- 배열 안의 잠긴 항목(id 목록)을 원래대로 되돌립니다. 지운 잠긴 항목은 끝에 다시 붙입니다.
-- p_free_fields에 적은 필드는 잠긴 항목이어도 새 값을 받습니다.
create or replace function public.dashboard_guard_items(p_old jsonb, p_new jsonb, p_locked text[], p_free_fields text[] default '{}')
returns jsonb
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v_result jsonb := '[]'::jsonb;
  v_item jsonb;
  v_old_item jsonb;
  v_seen text[] := '{}';
  v_field text;
begin
  if coalesce(array_length(p_locked, 1), 0) = 0 then return p_new; end if;
  if jsonb_typeof(p_old) is distinct from 'array' then return p_new; end if;
  if jsonb_typeof(p_new) is distinct from 'array' then p_new := '[]'::jsonb; end if;

  for v_item in select value from jsonb_array_elements(p_new) loop
    if (v_item->>'id') = any(p_locked) then
      select value into v_old_item from jsonb_array_elements(p_old) where value->>'id' = v_item->>'id' limit 1;
      foreach v_field in array coalesce(p_free_fields, '{}') loop
        if v_item ? v_field then
          v_old_item := jsonb_set(v_old_item, array[v_field], v_item->v_field);
        end if;
      end loop;
      v_result := v_result || jsonb_build_array(v_old_item);
      v_seen := v_seen || (v_item->>'id');
    else
      v_result := v_result || jsonb_build_array(v_item);
    end if;
  end loop;

  for v_old_item in
    select value from jsonb_array_elements(p_old)
    where value->>'id' = any(p_locked) and not ((value->>'id') = any(v_seen))
  loop
    v_result := v_result || jsonb_build_array(v_old_item);
  end loop;
  return v_result;
end;
$$;

-- 새로 생긴 항목(예전에 없던 id)의 작성자를 저장한 사람으로 고정합니다.
create or replace function public.dashboard_stamp_new_authors(p_old jsonb, p_new jsonb, p_uid text)
returns jsonb
language sql
immutable
set search_path = public, pg_temp
as $$
  select case when jsonb_typeof(p_new) <> 'array' then p_new else coalesce((
    select jsonb_agg(
      case when n.value ? 'id' and not exists (
        select 1 from jsonb_array_elements(case when jsonb_typeof(p_old) = 'array' then p_old else '[]'::jsonb end) o
        where o.value->>'id' = n.value->>'id'
      ) then jsonb_set(n.value, '{authorUserId}', to_jsonb(p_uid)) else n.value end
      order by n.ord)
    from jsonb_array_elements(p_new) with ordinality n(value, ord)
  ), '[]'::jsonb) end;
$$;

-- 영상·업무 한 건 안의 관리기록과 (업무의) 할 일을 지킵니다.
create or replace function public.dashboard_guard_parent(p_old jsonb, p_new jsonb, p_uid text, p_linked text[], p_guard_tasks boolean)
returns jsonb
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v_result jsonb := p_new;
  v_locked text[];
begin
  if p_old is null or jsonb_typeof(p_new) <> 'object' then return p_new; end if;

  if p_new ? 'records' or p_old ? 'records' then
    select coalesce(array_agg(r.value->>'id'), '{}') into v_locked
    from jsonb_array_elements(case when jsonb_typeof(p_old->'records') = 'array' then p_old->'records' else '[]'::jsonb end) r
    where coalesce(r.value->>'authorUserId', '') not in ('', p_uid);
    v_result := jsonb_set(v_result, '{records}',
      public.dashboard_stamp_new_authors(p_old->'records',
        public.dashboard_guard_items(p_old->'records', coalesce(p_new->'records', '[]'::jsonb), v_locked), p_uid));
  end if;

  if p_guard_tasks and (p_new ? 'tasks' or p_old ? 'tasks') then
    -- 업무 담당자로 연결돼 있으면 그 업무의 할 일은 모두 관리 가능
    if exists (
      select 1 from jsonb_array_elements_text(case when jsonb_typeof(p_old->'owners') = 'array' then p_old->'owners' else '[]'::jsonb end) w
      where w.value = any(p_linked)
    ) then
      return v_result;
    end if;
    select coalesce(array_agg(t.value->>'id'), '{}') into v_locked
    from jsonb_array_elements(case when jsonb_typeof(p_old->'tasks') = 'array' then p_old->'tasks' else '[]'::jsonb end) t
    where not exists (
      select 1 from jsonb_array_elements_text(case when jsonb_typeof(t.value->'owners') = 'array' then t.value->'owners' else '[]'::jsonb end) o
      where o.value = any(p_linked)
    ) and coalesce(t.value->>'owner', '') <> all(p_linked || '{}'::text[]);
    v_result := jsonb_set(v_result, '{tasks}', public.dashboard_guard_items(p_old->'tasks', coalesce(p_new->'tasks', '[]'::jsonb), v_locked));
  end if;
  return v_result;
end;
$$;

-- projects / works 배열 전체에 dashboard_guard_parent를 적용합니다(지운 영상·업무는 그대로 지워짐).
create or replace function public.dashboard_guard_parents(p_old jsonb, p_new jsonb, p_uid text, p_linked text[], p_guard_tasks boolean)
returns jsonb
language sql
immutable
set search_path = public, pg_temp
as $$
  select case when jsonb_typeof(p_new) <> 'array' then p_new else coalesce((
    select jsonb_agg(public.dashboard_guard_parent(o.value, n.value, p_uid, p_linked, p_guard_tasks) order by n.ord)
    from jsonb_array_elements(p_new) with ordinality n(value, ord)
    left join lateral (
      select value from jsonb_array_elements(case when jsonb_typeof(p_old) = 'array' then p_old else '[]'::jsonb end)
      where value->>'id' = n.value->>'id' limit 1
    ) o on true
  ), '[]'::jsonb) end;
$$;

create or replace function public.guard_dashboard_permissions()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_old jsonb := old.data;
  v_new jsonb := new.data;
  v_key text;
  v_locked text[];
  v_reply_locked text[];
  v_linked text[];
  v_own_old jsonb;
  v_users jsonb;
  v_post jsonb;
  v_posts jsonb := '[]'::jsonb;
  v_old_post jsonb;
begin
  -- 관리자·서버(비밀 키)·SQL Editor는 제한하지 않습니다.
  if new.id <> 'main' or v_uid is null or public.is_admin_user() then return new; end if;
  if jsonb_typeof(v_new) <> 'object' or jsonb_typeof(v_old) <> 'object' then
    raise exception '대시보드 데이터 형식이 올바르지 않습니다.';
  end if;

  -- 1) 관리자 전용 설정은 원래대로
  foreach v_key in array array['options', 'optionColors', 'owners', 'telegramDigest', 'studioTelegram', 'monthlyReport', 'ownerDefaultsVersion'] loop
    if v_old ? v_key then
      v_new := jsonb_set(v_new, array[v_key], v_old->v_key);
    else
      v_new := v_new - v_key;
    end if;
  end loop;

  -- 2) 계정 정보: 남의 항목은 원래대로, 내 항목의 역할·승인 상태도 원래대로, 남의 새 항목은 추가 불가
  if v_old ? 'users' or v_new ? 'users' then
    select coalesce(array_agg(u.value->>'id'), '{}') into v_locked
    from jsonb_array_elements(case when jsonb_typeof(v_old->'users') = 'array' then v_old->'users' else '[]'::jsonb end) u
    where u.value ? 'id' and u.value->>'id' <> v_uid;
    v_users := public.dashboard_guard_items(v_old->'users', coalesce(v_new->'users', '[]'::jsonb), v_locked);
    select u.value into v_own_old
    from jsonb_array_elements(case when jsonb_typeof(v_old->'users') = 'array' then v_old->'users' else '[]'::jsonb end) u
    where u.value->>'id' = v_uid limit 1;
    select coalesce(jsonb_agg(
      case when u.value->>'id' = v_uid then
        u.value || jsonb_build_object(
          'role', coalesce(to_jsonb(p.role), v_own_old->'role', 'null'::jsonb),
          'status', coalesce(to_jsonb(p.status), v_own_old->'status', 'null'::jsonb),
          'approved', coalesce(to_jsonb(p.approved), v_own_old->'approved', 'false'::jsonb))
      else u.value end order by u.ord), '[]'::jsonb)
    into v_users
    from jsonb_array_elements(case when jsonb_typeof(v_users) = 'array' then v_users else '[]'::jsonb end) with ordinality u(value, ord)
    left join public.profiles p on p.id::text = v_uid
    where not (u.value ? 'id')
      or u.value->>'id' = v_uid
      or exists (
        select 1 from jsonb_array_elements(case when jsonb_typeof(v_old->'users') = 'array' then v_old->'users' else '[]'::jsonb end) o
        where o.value->>'id' = u.value->>'id'
      );
    v_new := jsonb_set(v_new, '{users}', v_users);
  end if;

  -- 3) 게시글: 남의 글은 원래대로(조회 기록만 허용), 공지 지정은 관리자만, 새 글 작성자는 나
  if v_old ? 'boardPosts' or v_new ? 'boardPosts' then
    select coalesce(array_agg(p.value->>'id'), '{}') into v_locked
    from jsonb_array_elements(case when jsonb_typeof(v_old->'boardPosts') = 'array' then v_old->'boardPosts' else '[]'::jsonb end) p
    where coalesce(p.value->>'authorUserId', '') <> v_uid;
    v_new := jsonb_set(v_new, '{boardPosts}', public.dashboard_stamp_new_authors(v_old->'boardPosts',
      public.dashboard_guard_items(v_old->'boardPosts', coalesce(v_new->'boardPosts', '[]'::jsonb), v_locked, array['viewUserIds', 'viewLogs']), v_uid));
    for v_post in select value from jsonb_array_elements(v_new->'boardPosts') with ordinality e(value, ord) order by ord loop
      if coalesce(v_post->>'authorUserId', '') = v_uid then
        select value into v_old_post
        from jsonb_array_elements(case when jsonb_typeof(v_old->'boardPosts') = 'array' then v_old->'boardPosts' else '[]'::jsonb end)
        where value->>'id' = v_post->>'id' limit 1;
        v_post := v_post || jsonb_build_object(
          'isNotice', coalesce(v_old_post->'isNotice', 'false'::jsonb),
          'notifyOff', coalesce(v_old_post->'notifyOff', 'false'::jsonb),
          'noticeUntil', coalesce(v_old_post->'noticeUntil', 'null'::jsonb),
          'noticePeriodType', coalesce(v_old_post->'noticePeriodType', 'null'::jsonb));
      end if;
      v_posts := v_posts || jsonb_build_array(v_post);
    end loop;
    v_new := jsonb_set(v_new, '{boardPosts}', v_posts);
  end if;

  -- 4) 댓글: 남의 댓글은 원래대로, 새 댓글 작성자는 나
  --    내 댓글을 지우면 그 아래 남의 답글도 함께 지워지므로, 내 댓글에 달린 남의 답글은 삭제 표시(deletedAt)만 허용
  if v_old ? 'boardComments' or v_new ? 'boardComments' then
    with old_comments as (
      select value from jsonb_array_elements(case when jsonb_typeof(v_old->'boardComments') = 'array' then v_old->'boardComments' else '[]'::jsonb end)
    )
    select
      coalesce(array_agg(c.value->>'id') filter (where not coalesce(parent.mine, false)), '{}'),
      coalesce(array_agg(c.value->>'id') filter (where coalesce(parent.mine, false)), '{}')
    into v_locked, v_reply_locked
    from old_comments c
    left join lateral (
      select true as mine from old_comments pc
      where pc.value->>'id' = c.value->>'parentCommentId' and pc.value->>'authorUserId' = v_uid limit 1
    ) parent on true
    where coalesce(c.value->>'authorUserId', '') <> v_uid;
    v_new := jsonb_set(v_new, '{boardComments}', public.dashboard_stamp_new_authors(v_old->'boardComments',
      public.dashboard_guard_items(v_old->'boardComments',
        public.dashboard_guard_items(v_old->'boardComments', coalesce(v_new->'boardComments', '[]'::jsonb), v_locked),
        v_reply_locked, array['deletedAt']), v_uid));
  end if;

  -- 5) 영상·업무 관리기록(작성자만), 업무 할 일(담당자만)
  select coalesce(array_agg(o.value->>'id'), '{}') into v_linked
  from jsonb_array_elements(case when jsonb_typeof(v_old->'owners') = 'array' then v_old->'owners' else '[]'::jsonb end) o
  where o.value->>'linkedUserId' = v_uid and coalesce(o.value->>'status', '') not in ('inactive', 'deleted');
  if v_new ? 'projects' then
    v_new := jsonb_set(v_new, '{projects}', public.dashboard_guard_parents(v_old->'projects', v_new->'projects', v_uid, v_linked, false));
  end if;
  if v_new ? 'works' then
    v_new := jsonb_set(v_new, '{works}', public.dashboard_guard_parents(v_old->'works', v_new->'works', v_uid, v_linked, true));
  end if;

  new.data := v_new;
  return new;
end;
$$;

drop trigger if exists dashboard_state_guard_permissions on public.dashboard_state;
create trigger dashboard_state_guard_permissions
before update on public.dashboard_state
for each row execute function public.guard_dashboard_permissions();

-- 'main' 말고 다른 줄(텔레그램 전송 기록·예약 잠금 등)은 관리자만 만들고 고칠 수 있게 합니다.
drop policy if exists "dashboard_insert_approved" on public.dashboard_state;
create policy "dashboard_insert_approved"
on public.dashboard_state for insert
with check (public.is_approved_user() and (id = 'main' or public.is_admin_user()));

drop policy if exists "dashboard_update_approved" on public.dashboard_state;
create policy "dashboard_update_approved"
on public.dashboard_state for update
using (public.is_approved_user() and (id = 'main' or public.is_admin_user()))
with check (public.is_approved_user() and (id = 'main' or public.is_admin_user()));

revoke all on function public.dashboard_guard_items(jsonb, jsonb, text[], text[]) from public, anon, authenticated;
revoke all on function public.dashboard_stamp_new_authors(jsonb, jsonb, text) from public, anon, authenticated;
revoke all on function public.dashboard_guard_parent(jsonb, jsonb, text, text[], boolean) from public, anon, authenticated;
revoke all on function public.dashboard_guard_parents(jsonb, jsonb, text, text[], boolean) from public, anon, authenticated;
revoke all on function public.guard_dashboard_permissions() from public, anon, authenticated;

-- 구버전에서 남은 허용 정책은 새 정책과 OR로 합쳐지므로 함께 정리합니다.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='dashboard_state' and policyname='dashboard_select_approved')
     or not exists (select 1 from pg_policies where schemaname='public' and tablename='dashboard_state' and policyname='dashboard_delete_admin')
     or not exists (select 1 from pg_policies where schemaname='public' and tablename='profiles' and policyname='profiles_select_own_or_admin')
     or not exists (select 1 from pg_policies where schemaname='public' and tablename='profiles' and policyname='profiles_update_admin')
  then raise exception 'Required policies missing'; end if;
end $$;
drop policy if exists dashboard_state_insert_approved on public.dashboard_state;
drop policy if exists dashboard_state_update_approved on public.dashboard_state;
drop policy if exists dashboard_state_select_approved on public.dashboard_state;
drop policy if exists dashboard_state_delete_admin on public.dashboard_state;
drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
commit;
