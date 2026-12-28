begin;
set local lock_timeout='4s';
revoke execute on function public.create_share_link(text,text), public.current_organization_id(), public.draw_today(), public.get_today_draw_dashboard(), public.is_admin_user(), public.is_approved_user() from public, anon;
revoke execute on function public.handle_new_user(), public.set_updated_at() from public, anon, authenticated;
alter function public.set_updated_at() set search_path = pg_catalog, pg_temp;
-- 공유 링크 끄기. Supabase SQL Editor에 그대로 붙여넣어 한 번 실행하세요. 여러 번 실행해도 안전합니다.
--
-- 지금까지는 공유 링크를 한 번 만들면 끌 방법이 없었습니다(active 칸은 있었지만 바꾸는 기능이 없었음).
-- - get_share_link_status: 이 영상·업무의 공유 링크가 켜져 있는지 확인(승인된 팀원)
-- - revoke_share_link: 링크를 끄고 토큰을 새로 바꿈(승인된 팀원). 예전 링크는 다시 공유해도 살아나지 않고,
--   다시 공유하면 새 링크가 만들어집니다.

create or replace function public.get_share_link_status(p_entity_type text, p_entity_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_link public.share_links%rowtype;
begin
  if auth.uid() is null or public.is_approved_user() is not true then
    raise exception 'approved user required';
  end if;
  select * into v_link from public.share_links
  where entity_type = p_entity_type and entity_id = p_entity_id;
  if not found then
    return jsonb_build_object('active', false);
  end if;
  return jsonb_build_object('active', v_link.active, 'updatedAt', v_link.updated_at, 'createdAt', v_link.created_at);
end;
$$;

create or replace function public.revoke_share_link(p_entity_type text, p_entity_id text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if auth.uid() is null or public.is_approved_user() is not true then
    raise exception 'approved user required';
  end if;
  update public.share_links
  set active = false, token = gen_random_uuid(), updated_at = now()
  where entity_type = p_entity_type and entity_id = p_entity_id and active = true;
  return found;
end;
$$;

revoke all on function public.get_share_link_status(text, text) from public, anon;
revoke all on function public.revoke_share_link(text, text) from public, anon;
grant execute on function public.get_share_link_status(text, text) to authenticated;
grant execute on function public.revoke_share_link(text, text) to authenticated;

-- 링크 한 건에 속한 공개 필드만 반환한다.
create or replace function public.get_shared_item(p_token uuid)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  l public.share_links%rowtype;
  s jsonb;
  e jsonb;
  t jsonb;
  o jsonb;
begin
  select * into l from public.share_links where token=p_token and active and entity_type in ('project','work');
  if not found then return null; end if;
  select data into s from public.dashboard_state where id='main';
  select x into e from jsonb_array_elements(s -> (case when l.entity_type='project' then 'projects' else 'works' end)) x
    where x->>'id'=l.entity_id limit 1;
  if e is null then return null; end if;

  select coalesce(jsonb_agg(filtered.item order by ord),'[]') into t
  from jsonb_array_elements(case when l.entity_type='project' then s->'tasks' else e->'tasks' end)
    with ordinality as items(task,ord)
  cross join lateral (
    select jsonb_object_agg(key,value) as item from jsonb_each(task)
    where key in ('id','projectId','text','title','done','dueDate','noDueDate','allDay','startTime','endTime','owners','owner','type')
  ) filtered
  where (l.entity_type='work' or task->>'projectId'=l.entity_id) and filtered.item is not null;

  select jsonb_object_agg(key,value) into e from jsonb_each(e)
    where key in ('id','title','type','status','owners','progress','kickoffDate','shootDate','firstEditDate','finalDate','startTime','endTime','allDay','noSchedule','broadcastCompleted');
  select coalesce(jsonb_agg(jsonb_build_object('id',x->>'id','name',x->>'name','status','active')),'[]') into o
    from jsonb_array_elements(s->'owners') x
    where coalesce(x->>'status','active') <> 'deleted'
      and exists (select from jsonb_array_elements(t || jsonb_build_array(e)) y
        where (y->'owners') ? (x->>'id') or (y->'owners') ? (x->>'name')
          or y->>'owner' in (x->>'id',x->>'name'));
  if l.entity_type='work' then
    e := jsonb_set(e,'{tasks}',t);
    t := '[]';
  end if;
  return jsonb_build_object('entityType',l.entity_type,'entityId',l.entity_id,'entity',e,
    'owners',o,'tasks',t,'sharedAt',l.updated_at);
end;
$$;
revoke execute on function public.get_shared_item(uuid) from public;
grant execute on function public.get_shared_item(uuid) to anon, authenticated;
commit;
