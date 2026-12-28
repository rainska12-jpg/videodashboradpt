-- 모바일 더보기: 프로필 사진, 연락처, 조직도에 필요한 최소 변경
-- 운영 DB에는 자동 실행하지 않습니다. Supabase SQL Editor에서 검토 후 실행하세요.

begin;

alter table public.profiles
  add column if not exists department text,
  add column if not exists phone text,
  add column if not exists avatar_path text,
  add column if not exists organization_visible boolean not null default true,
  add column if not exists sort_order integer not null default 0,
  add column if not exists updated_at timestamptz not null default now();

-- 일반 사용자는 역할·승인 상태를 직접 바꾸지 못하고 연락처와 본인 사진 경로만 수정합니다.
create or replace function public.update_my_profile(
  p_phone text default null,
  p_avatar_path text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_avatar_path text;
begin
  if public.is_approved_user() is not true or auth.uid() is null then
    raise exception 'permission denied';
  end if;

  next_avatar_path := nullif(trim(coalesce(p_avatar_path, '')), '');
  if next_avatar_path is not null
     and next_avatar_path !~ ('^' || auth.uid()::text || '/[A-Za-z0-9_-]+[.]webp$') then
    raise exception 'invalid avatar path';
  end if;

  update public.profiles
  set phone = nullif(left(trim(coalesce(p_phone, '')), 60), ''),
      avatar_path = next_avatar_path,
      updated_at = now()
  where id = auth.uid();
end;
$$;

revoke all on function public.update_my_profile(text, text) from public, anon;
grant execute on function public.update_my_profile(text, text) to authenticated;

-- 승인된 사용자가 볼 수 있는 조직도 공개 필드만 반환합니다.
create or replace function public.get_organization_directory()
returns table (
  id uuid,
  name text,
  "position" text,
  department text,
  role text,
  status text,
  approved boolean,
  avatar_path text,
  organization_visible boolean,
  sort_order integer,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.is_approved_user() is not true or auth.uid() is null then
    raise exception 'permission denied';
  end if;

  return query
  select p.id, p.name, p.position, p.department, p.role::text, p.status::text, p.approved,
         p.avatar_path, p.organization_visible, p.sort_order, p.created_at
  from public.profiles p
  where p.approved = true
    and p.status = 'approved'
    and p.organization_visible = true
  order by p.sort_order asc, p.name asc;
end;
$$;

revoke all on function public.get_organization_directory() from public, anon;
grant execute on function public.get_organization_directory() to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-images',
  'profile-images',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "profile_images_select_approved" on storage.objects;
create policy "profile_images_select_approved"
on storage.objects for select
to authenticated
using (bucket_id = 'profile-images' and public.is_approved_user());

drop policy if exists "profile_images_insert_own" on storage.objects;
create policy "profile_images_insert_own"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'profile-images'
  and public.is_approved_user()
  and name ~ ('^' || auth.uid()::text || '/[A-Za-z0-9_-]+[.]webp$')
);

drop policy if exists "profile_images_delete_own_or_admin" on storage.objects;
create policy "profile_images_delete_own_or_admin"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'profile-images'
  and public.is_approved_user()
  and (split_part(name, '/', 1) = auth.uid()::text or public.is_admin_user())
);

-- 공동 업무 데이터에는 개인 연락처와 임시 사진 링크를 남기지 않습니다.
create or replace function public.strip_shared_profile_secrets()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.id = 'main' and jsonb_typeof(new.data->'users') = 'array' then
    new.data := jsonb_set(new.data, '{users}', coalesce((
      select jsonb_agg(case when jsonb_typeof(u) = 'object'
        then u - 'phone' - 'avatarUrl' - 'avatar_url' else u end order by ord)
      from jsonb_array_elements(new.data->'users') with ordinality as items(u,ord)
    ), '[]'::jsonb));
  end if;
  return new;
end;
$$;
revoke all on function public.strip_shared_profile_secrets() from public, anon, authenticated;
create or replace trigger dashboard_state_strip_profile_secrets
before insert or update on public.dashboard_state
for each row execute function public.strip_shared_profile_secrets();

commit;

-- 긴급 중단 시 사진 정책 3개와 프로필 RPC 2개의 실행 권한을 회수합니다.
-- 기존 컬럼과 사진 및 개인정보 제거 트리거는 유지합니다.
