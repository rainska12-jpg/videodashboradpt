-- PT 2026-12-29 변경 전 권한. 복구 시 공개 범위가 넓어지므로 검토 후 실행.
begin;
grant execute on function public.create_share_link(text,text), public.current_organization_id(), public.draw_today(), public.get_today_draw_dashboard() to anon;
grant execute on function public.is_admin_user(), public.is_approved_user() to public, anon;
grant execute on function public.handle_new_user(), public.set_updated_at() to public, anon, authenticated;
alter function public.set_updated_at() reset search_path;
drop function if exists public.revoke_share_link(text,text);
drop function if exists public.get_share_link_status(text,text);
create or replace function public.get_shared_item(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_link public.share_links%rowtype;
  v_state jsonb;
  v_entity jsonb;
  v_owners jsonb;
  v_tasks jsonb;
  v_collection text;
begin
  select * into v_link
  from public.share_links
  where token = p_token and active = true;

  if not found then
    return null;
  end if;

  select data into v_state
  from public.dashboard_state
  where id = 'main';

  v_collection := case when v_link.entity_type = 'project' then 'projects' else 'works' end;
  select entity into v_entity
  from jsonb_array_elements(coalesce(v_state -> v_collection, '[]'::jsonb)) entity
  where entity ->> 'id' = v_link.entity_id
  limit 1;

  if v_entity is null then
    return null;
  end if;

  select coalesce(
    jsonb_agg(jsonb_build_object(
      'id', owner ->> 'id',
      'name', owner ->> 'name',
      'status', coalesce(owner ->> 'status', 'active')
    )),
    '[]'::jsonb
  ) into v_owners
  from jsonb_array_elements(coalesce(v_state -> 'owners', '[]'::jsonb)) owner
  where coalesce(owner ->> 'status', 'active') <> 'deleted';

  if v_link.entity_type = 'project' then
    select coalesce(jsonb_agg(task), '[]'::jsonb) into v_tasks
    from jsonb_array_elements(coalesce(v_state -> 'tasks', '[]'::jsonb)) task
    where task ->> 'projectId' = v_link.entity_id;
  else
    v_tasks := '[]'::jsonb;
  end if;

  return jsonb_build_object(
    'entityType', v_link.entity_type,
    'entityId', v_link.entity_id,
    'entity', v_entity,
    'options', coalesce(v_state -> 'options', '{}'::jsonb),
    'optionColors', coalesce(v_state -> 'optionColors', '{}'::jsonb),
    'owners', v_owners,
    'tasks', v_tasks,
    'sharedAt', v_link.updated_at
  );
end;
$$;
commit;
