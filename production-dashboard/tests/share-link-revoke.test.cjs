const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const sql = fs.readFileSync(path.join(root, 'supabase/share_link_revoke_migration.sql'), 'utf8');
function fn(name) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name} 함수가 있어야 합니다`);
  const end = source.indexOf('\nfunction ', start + 1);
  return source.slice(start - (source.slice(start - 6, start) === 'async ' ? 6 : 0), end < 0 ? undefined : end);
}

function harness({ statusReply = { data: { active: true }, error: null }, revokeReply = { error: null } } = {}) {
  const els = {};
  for (const id of ['projectShareStatus', 'workShareStatus', 'deleteConfirmModal', 'deleteConfirmTitle', 'deleteConfirmMessage', 'deleteConfirmBtn', 'deleteConfirmCancelBtn']) {
    els[id] = { hidden: true, textContent: '', classList: { add() {}, remove() {} }, setAttribute() {}, focus() {} };
  }
  const log = { rpc: [], toasts: [] };
  const replies = { get_share_link_status: statusReply, revoke_share_link: revokeReply };
  const ctx = vm.createContext({
    console: { warn() {}, log() {} }, Date, Map, Promise,
    $: (selector) => els[selector.replace('#', '')] || null,
    getSupabaseClient: () => ({ rpc: async (name, args) => { log.rpc.push([name, args]); const r = replies[name]; return typeof r === 'function' ? r() : r; } }),
    showToast: (message) => log.toasts.push(message)
  });
  vm.runInContext('var SUPABASE_ENABLED = true, activeProjectId = "p1", activeWorkId = null, pendingDeleteAction = null;', ctx);
  vm.runInContext(source.match(/const SHARE_STATUS_TTL_MS = .*\n/)[0].replace('const ', 'var '), ctx);
  vm.runInContext('var shareLinkStatuses = new Map();', ctx);
  for (const name of ['shareLinkStatusKey', 'activeShareEntityId', 'showShareLinkStatus', 'renderShareLinkStatus', 'refreshShareLinkStatus',
    'setShareLinkActive', 'confirmRevokeShareLink', 'revokeShareLink', 'confirmDelete']) {
    vm.runInContext(fn(name), ctx);
  }
  return { run: (code) => vm.runInContext(code, ctx), els, log };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

test('상세를 열면 공유 상태를 한 번 확인하고, 켜져 있으면 끄기 안내를 보여준다', async () => {
  const h = harness();
  h.run('renderShareLinkStatus("project", "p1", true)');
  assert.equal(h.els.projectShareStatus.hidden, true, '확인 전에는 숨김');
  await settle();
  assert.equal(h.els.projectShareStatus.hidden, false);
  assert.deepEqual(JSON.parse(JSON.stringify(h.log.rpc[0])), ['get_share_link_status', { p_entity_type: 'project', p_entity_id: 'p1' }]);
  h.run('renderShareLinkStatus("project", "p1", true)');
  h.run('renderShareLinkStatus("project", "p1", true)');
  await settle();
  assert.equal(h.log.rpc.length, 1, '다시 그릴 때마다 서버에 묻지 않는다(1분 캐시)');
  assert.equal(h.els.projectShareStatus.hidden, false);
});

test('공유 링크 화면(손님)이나 수정 권한이 없으면 확인도 표시도 하지 않는다', async () => {
  const h = harness();
  h.run('renderShareLinkStatus("project", "p1", false)');
  await settle();
  assert.equal(h.log.rpc.length, 0);
  assert.equal(h.els.projectShareStatus.hidden, true);
});

test('서버에 함수가 아직 없으면(SQL 미실행) 조용히 숨긴다', async () => {
  const h = harness({ statusReply: { data: null, error: { message: 'Could not find the function public.get_share_link_status' } } });
  h.run('renderShareLinkStatus("project", "p1", true)');
  await settle();
  assert.equal(h.els.projectShareStatus.hidden, true);
  assert.equal(h.log.toasts.length, 0);
});

test('링크 끄기: 확인 창 문구를 바꿔 묻고, 끄면 안내를 숨긴다. 다른 삭제 창은 원래 문구로 돌아간다', async () => {
  const h = harness();
  h.run('setShareLinkActive("project", "p1", true)');
  assert.equal(h.els.projectShareStatus.hidden, false);
  h.run('confirmRevokeShareLink("project", "p1")');
  assert.equal(h.els.deleteConfirmTitle.textContent, '공유 링크를 끌까요?');
  assert.match(h.els.deleteConfirmMessage.textContent, /다시 공유하면 새 링크/);
  assert.equal(h.els.deleteConfirmBtn.textContent, '링크 끄기');
  await h.run('pendingDeleteAction()');
  assert.deepEqual(JSON.parse(JSON.stringify(h.log.rpc.at(-1))), ['revoke_share_link', { p_entity_type: 'project', p_entity_id: 'p1' }]);
  assert.equal(h.els.projectShareStatus.hidden, true);
  assert.match(h.log.toasts.at(-1), /공유 링크를 껐습니다/);
  h.run('confirmDelete(() => {})');
  assert.equal(h.els.deleteConfirmTitle.textContent, '삭제하시겠습니까?');
  assert.equal(h.els.deleteConfirmBtn.textContent, '삭제');
});

test('끄기에 실패하면 안내를 그대로 두고 이유를 알린다', async () => {
  const h = harness({ revokeReply: { error: { message: 'Could not find the function public.revoke_share_link' } } });
  h.run('setShareLinkActive("project", "p1", true)');
  await h.run('revokeShareLink("project", "p1")');
  assert.equal(h.els.projectShareStatus.hidden, false);
  assert.match(h.log.toasts.at(-1), /share_link_revoke_migration\.sql/);
});

test('확인하는 사이 공유·끄기를 하면 늦게 온 확인 결과로 덮어쓰지 않는다', async () => {
  let resolve;
  const h = harness({ statusReply: () => new Promise((r) => { resolve = r; }) });
  h.run('renderShareLinkStatus("project", "p1", true)');
  h.run('setShareLinkActive("project", "p1", false)');
  resolve({ data: { active: true }, error: null });
  await settle();
  assert.equal(h.els.projectShareStatus.hidden, true);
});

test('다른 영상으로 옮긴 뒤 도착한 결과는 지금 화면에 표시하지 않는다', async () => {
  const h = harness();
  h.run('renderShareLinkStatus("project", "p1", true); activeProjectId = "p2"');
  await settle();
  assert.equal(h.els.projectShareStatus.hidden, true);
});

test('화면·상세·공유 생성이 연결되어 있고, SQL은 끌 때 토큰을 바꾼다', () => {
  for (const kind of ['project', 'work']) {
    assert.match(html, new RegExp(`id="${kind}ShareStatus" class="share-link-status" role="status" hidden`));
    assert.match(html, new RegExp(`data-share-revoke="${kind}"`));
    assert.match(source, new RegExp(`renderShareLinkStatus\\("${kind}", ${kind}\\.id, editable && !sharedGuest\\);`));
  }
  assert.match(html, /<p id="deleteConfirmMessage">/);
  assert.match(fn('createAndCopyShareLink'), /setShareLinkActive\(entityType, entityId, true\);/);
  assert.match(sql, /set active = false, token = gen_random_uuid\(\), updated_at = now\(\)/);
  assert.match(sql, /if not public\.is_approved_user\(\) then/);
  assert.match(sql, /grant execute on function public\.revoke_share_link\(text, text\) to authenticated;/);
  assert.doesNotMatch(sql, /revoke_share_link\(text, text\) to anon/);
});
