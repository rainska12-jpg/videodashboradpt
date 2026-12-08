const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const sync = require(path.join(root, 'lib/dashboard-sync.js'));
const block = source.slice(source.indexOf('// ── 실시간 반영: 다른 팀원이'), source.indexOf('async function fetchSharedLinkPayload('));

function harness({ remote, version = 'v1', remoteVersionNow = 'v2', local } = {}) {
  const base = local || { projects: [{ id: 'p1', title: '영상' }], works: [] };
  const remoteValue = remote || { projects: [{ id: 'p1', title: '영상 (팀원 수정)' }], works: [] };
  const log = { versionChecks: 0, reads: 0, renders: 0, detailRenders: 0, closed: [], toasts: [], audits: 0, persisted: 0, sent: [], channelHandlers: {}, removed: 0 };
  const channel = {
    on(type, filter, handler) { log.channelHandlers[filter.event] = handler; return channel; },
    subscribe() { log.subscribed = true; return channel; },
    send(message) { log.sent.push(message); return Promise.resolve('ok'); }
  };
  const client = {
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => { log.versionChecks++; return { data: { updated_at: remoteVersionNow }, error: null }; } }) }) }),
    channel: () => channel,
    removeChannel: () => { log.removed++; return Promise.resolve(); }
  };
  const document = { activeElement: null, visibilityState: 'visible', getElementById: () => ({ open: false }) };
  const ctx = vm.createContext({
    structuredClone, console, setTimeout, clearTimeout, Promise, Date, Number,
    setInterval: () => 1, clearInterval() {},
    window: { DashboardSync: sync }, document, log,
    getSupabaseClient: () => client,
    awaitSyncResponse: (request) => request,
    readRemoteDashboard: async () => { log.reads++; return { value: structuredClone(remoteValue), version: remoteVersionNow }; },
    mergeProfileUser() {}, resetActivityAuditSnapshot() { log.audits++; }, persistDashboardLocally() { log.persisted++; },
    renderAll() { log.renders++; }, renderProjectDetail() { log.detailRenders++; }, renderWorkDetail() { log.detailRenders++; },
    performCloseProjectDetail() { log.closed.push('project'); ctx.activeProjectId = null; },
    performCloseWorkDetail() { log.closed.push('work'); ctx.activeWorkId = null; },
    showToast(message) { log.toasts.push(message); },
    saveRemoteDashboardState() {}, queueRemoteSave() {}
  });
  vm.runInContext(`
    var state = ${JSON.stringify(base)}; var remoteBase = structuredClone(state);
    var remoteStateLoaded = true, isRemoteHydrating = false, remotePending = false, remoteSavePromise = null, syncStatus = 'saved';
    var sharedGuestMode = false, currentProfile = { id: 'me', approved: true }, DASHBOARD_STATE_ROW_ID = 'main';
    var activeProjectId = null, activeWorkId = null, activeDropdownAnchor = null, activeDateAnchor = null, activeTimeAnchor = null;
    var boardEditorPostId = null, studioTelegramRuleEditor = null, mobileStudioFormOpen = false;
  `, ctx);
  vm.runInContext(block.replace(/^let /gm, 'var '), ctx);
  vm.runInContext(`remoteVersion = ${JSON.stringify(version)};`, ctx);
  return { ctx, log, document, run: (code) => vm.runInContext(code, ctx) };
}

test('팀원이 저장한 새 내용을 새로고침 없이 내 화면에 합치고 다시 그린다', async () => {
  const h = harness();
  assert.equal(await h.run('refreshRemoteDashboardState()'), true);
  assert.equal(h.run('state.projects[0].title'), '영상 (팀원 수정)');
  assert.equal(h.run('remoteBase.projects[0].title'), '영상 (팀원 수정)');
  assert.equal(h.run('remoteVersion'), 'v2');
  assert.equal(h.log.renders, 1);
  assert.equal(h.log.audits, 1, '팀원 변경이 내 활동 기록으로 남지 않게 비교 기준을 다시 잡는다');
});

test('서버 저장 시각이 같으면 전체 데이터를 받지 않는다', async () => {
  const h = harness({ version: '2026-12-08T01:00:00+00:00', remoteVersionNow: '2026-12-08T01:00:00.000Z' });
  assert.equal(await h.run('refreshRemoteDashboardState()'), false);
  assert.equal(h.log.versionChecks, 1);
  assert.equal(h.log.reads, 0, '형식만 다른 같은 시각도 같은 저장으로 본다');
});

test('내게 저장 안 된 수정이 있거나 저장 중·충돌 확인 중이면 건드리지 않는다', async () => {
  for (const setup of ['remotePending = true', "remoteSavePromise = Promise.resolve(true)", "syncStatus = 'conflict'", 'sharedGuestMode = true']) {
    const h = harness();
    h.run(setup);
    assert.equal(await h.run('refreshRemoteDashboardState()'), false, setup);
    assert.equal(h.log.reads, 0, setup);
    assert.equal(h.run('state.projects[0].title'), '영상', setup);
  }
});

test('입력 중이면 데이터만 합쳐 두고 화면 갱신은 입력이 끝난 뒤에 한다', async () => {
  const h = harness();
  h.document.activeElement = { matches: () => true };
  await h.run('refreshRemoteDashboardState()');
  assert.equal(h.run('state.projects[0].title'), '영상 (팀원 수정)');
  assert.equal(h.log.renders, 0, '입력 중에는 다시 그리지 않는다');
  h.run('flushDeferredRemoteRender()');
  assert.equal(h.log.renders, 0, '아직 입력 중');
  h.document.activeElement = null;
  h.run('flushDeferredRemoteRender()');
  assert.equal(h.log.renders, 1);
  h.run('flushDeferredRemoteRender()');
  assert.equal(h.log.renders, 1, '한 번만 갱신');
});

test('드롭다운·게시글 작성·모바일 등록 창이 열려 있으면 화면 갱신을 미룬다', async () => {
  for (const setup of ['activeDropdownAnchor = {}', "boardEditorPostId = ''", 'mobileStudioFormOpen = true', 'studioTelegramRuleEditor = {}']) {
    const h = harness();
    h.run(setup);
    await h.run('refreshRemoteDashboardState()');
    assert.equal(h.log.renders, 0, setup);
    assert.equal(h.run('remoteRenderDeferred'), true, setup);
  }
});

test('열어 둔 영상을 팀원이 삭제하면 상세창을 닫고 알린다', async () => {
  const h = harness({ remote: { projects: [], works: [] } });
  h.run("activeProjectId = 'p1'");
  await h.run('refreshRemoteDashboardState()');
  assert.deepEqual(h.log.closed, ['project']);
  assert.match(h.log.toasts[0], /다른 팀원이 삭제/);
  assert.equal(h.log.detailRenders, 0);
});

test('열어 둔 항목이 남아 있으면 상세창도 새 내용으로 다시 그린다', async () => {
  const h = harness();
  h.run("activeProjectId = 'p1'");
  await h.run('refreshRemoteDashboardState()');
  assert.deepEqual(h.log.closed, []);
  assert.equal(h.log.detailRenders, 1);
});

test('동시에 여러 번 확인 요청이 와도 서버 확인은 겹치지 않는다', async () => {
  const h = harness();
  await Promise.all([h.run('refreshRemoteDashboardState()'), h.run('refreshRemoteDashboardState()'), h.run('refreshRemoteDashboardState()')]);
  assert.equal(h.log.reads, 1);
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(h.log.reads, 1, '대기 중 요청은 한 번 더 확인하지만 같은 저장이면 받지 않는다');
});

test('저장 알림 채널: 시작하면 구독하고, 알림을 받으면 확인하고, 내 저장 뒤에는 알림을 보낸다', async () => {
  const h = harness();
  h.run('startRemoteWatch()');
  assert.equal(h.log.subscribed, true);
  h.log.channelHandlers.saved();
  await h.run('remoteRefreshPromise');
  assert.equal(h.log.reads, 1);
  h.run('announceRemoteSave()');
  assert.equal(h.log.sent[0].event, 'saved');
  h.run('stopRemoteWatch()');
  assert.equal(h.log.removed, 1);
  h.run('announceRemoteSave()');
  assert.equal(h.log.sent.length, 1, '끈 뒤에는 보내지 않는다');
});

test('저장 함수와 불러오기 함수가 실시간 반영과 연결되어 있다', () => {
  const save = source.slice(source.indexOf('async function saveRemoteDashboardState('), source.indexOf('function queueRemoteSave('));
  assert.match(save, /remoteVersion = data\[0\]\.updated_at/);
  assert.match(save, /setSyncStatus\("saved"\);\s*announceRemoteSave\(\);/);
  const load = source.slice(source.indexOf('async function loadRemoteDashboardState('), source.indexOf('function setPendingBasicCommitStatus') > 0 ? source.indexOf('function setPendingBasicCommitStatus') : undefined);
  assert.match(load, /remoteVersion = latest\.version;/);
  assert.match(load, /startRemoteWatch\(\);/);
});
