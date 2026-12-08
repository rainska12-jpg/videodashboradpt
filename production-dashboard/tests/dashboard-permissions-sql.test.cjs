const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sql = fs.readFileSync(path.join(__dirname, '../supabase/dashboard_permissions_migration.sql'), 'utf8');
const schema = fs.readFileSync(path.join(__dirname, '../supabase/schema.sql'), 'utf8');

// 실제 동작은 PGlite(가상 Postgres)로 확인했습니다(README 참고). 여기서는 규칙이 빠지거나 바뀌지 않았는지 지킵니다.
test('관리자·서버·SQL Editor는 제한 없이, 나머지는 main 저장 때 검사한다', () => {
  assert.match(sql, /if new\.id <> 'main' or v_uid is null or public\.is_admin_user\(\) then return new; end if;/);
  assert.match(sql, /create trigger dashboard_state_guard_permissions\s+before update on public\.dashboard_state/);
  assert.match(sql, /security definer/);
});

test('관리자 전용 설정 목록', () => {
  const list = sql.match(/foreach v_key in array array\[([^\]]+)\]/)[1];
  for (const key of ['options', 'optionColors', 'owners', 'telegramDigest', 'studioTelegram', 'monthlyReport']) {
    assert.match(list, new RegExp(`'${key}'`), key);
  }
});

test('작성자·담당자 규칙: 게시글 조회 기록만 허용, 공지는 관리자만, 새 글 작성자 고정, 업무 할 일은 담당자만', () => {
  assert.match(sql, /array\['viewUserIds', 'viewLogs'\]/);
  assert.match(sql, /'isNotice', coalesce\(v_old_post->'isNotice', 'false'::jsonb\)/);
  assert.match(sql, /v_reply_locked, array\['deletedAt'\]/);
  assert.match(sql, /dashboard_stamp_new_authors\(v_old->'boardPosts'/);
  assert.match(sql, /dashboard_stamp_new_authors\(v_old->'boardComments'/);
  assert.match(sql, /dashboard_guard_parents\(v_old->'works', v_new->'works', v_uid, v_linked, true\)/);
  assert.match(sql, /dashboard_guard_parents\(v_old->'projects', v_new->'projects', v_uid, v_linked, false\)/);
  assert.match(sql, /'role', coalesce\(to_jsonb\(p\.role\)/, '내 계정 역할은 profiles 값으로 고정');
});

test('main 말고 다른 줄은 관리자만 쓰기 — 마이그레이션과 기본 스키마가 같다', () => {
  for (const text of [sql, schema]) {
    assert.match(text, /with check \(public\.is_approved_user\(\) and \(id = 'main' or public\.is_admin_user\(\)\)\);/);
    assert.match(text, /using \(public\.is_approved_user\(\) and \(id = 'main' or public\.is_admin_user\(\)\)\)/);
  }
});
