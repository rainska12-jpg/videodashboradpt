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
set search_path = public, pg_temp
as $$
declare
  v_link public.share_links%rowtype;
begin
  if not public.is_approved_user() then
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
set search_path = public, pg_temp
as $$
begin
  if not public.is_approved_user() then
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
