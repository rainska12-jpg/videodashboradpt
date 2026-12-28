const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require('node:path').join(__dirname, '../app.js'), 'utf8');
const storage = () => {
  const data = {};
  Object.defineProperties(data, {
    getItem: { configurable: true, value(key) { return this[key] ?? null; } },
    setItem: { configurable: true, value(key, value) { this[key] = value; } },
    removeItem: { configurable: true, value(key) { delete this[key]; } }
  });
  return data;
};
const initial = () => ({ projects: [{ id: 'p', title: '영상', memo: '초안' }], currentUser: 'u' });
function harness(localStorage = storage()) {
  const remote = { value: initial(), version: '2026-09-30T01:00:00.000Z', fail: false, writes: 0, beforeWrite: null };
  const client = { from() {
    let row = null, expected;
    return {
      select() {
        if (!row) return this;
        return (async () => {
          if (remote.beforeWrite) await remote.beforeWrite();
          if (remote.fail) return { error: new Error('offline') };
          if (expected && expected !== remote.version) return { data: [] };
          remote.value = structuredClone(row.data); remote.version = row.updated_at; remote.writes++;
          return { data: [{ updated_at: remote.version }] };
        })();
      },
      eq(key, value) { if (key === 'updated_at') expected = value; return this; },
      async maybeSingle() { return remote.fail ? { error: new Error('offline') } : { data: { data: structuredClone(remote.value), updated_at: remote.version } }; },
      update(value) { row = value; return this; }, insert(value) { row = value; return this; }
    };
  } };
  const ctx = vm.createContext({ localStorage, sessionStorage: storage(), crypto: { randomUUID: () => 'tab1' }, structuredClone, console: { warn() {} },
    window: { DashboardSync: require('../lib/dashboard-sync.js') }, navigator: { onLine: true }, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
    document: { activeElement: { matches: () => true } },
    getSupabaseClient: () => client, normalizeState: value => value, migrateOwnerState: value => value, resetActivityAuditSnapshot() {} });
  vm.runInContext(`const STORAGE_KEY='test'; const SUPABASE_URL='server'; const SUPABASE_ENABLED=true; const DASHBOARD_STATE_ROW_ID='main'; let currentProfile={id:'u', approved:true}; let remoteStateLoaded=false, remoteSaveTimer=null, isRemoteHydrating=false, monthlyReportSharedPromptSnapshot=''; let state=${JSON.stringify(initial())}; function mergeProfileUser() {state.currentUser='u';}`, ctx);
  vm.runInContext(source.slice(source.indexOf('let remoteBase ='), source.indexOf('async function fetchSharedLinkPayload()')), ctx);
  vm.runInContext('const actualSetSyncStatus = setSyncStatus; setSyncStatus = (status) => {syncStatus=status}; resolveSyncConflicts=async()=>"";',ctx);
  return { ctx, remote, localStorage, run: js => vm.runInContext(js, ctx) };
}

test('failed save survives reload and merges new team changes before retrying', async () => {
  const h = harness(); await h.run('loadRemoteDashboardState()');
  h.run('state.projects[0].memo="작성한 메모"; queueRemoteSave()'); h.remote.fail = true;
  assert.equal(await h.run('saveRemoteDashboardState()'), false);
  assert.equal(h.run('remotePending'), true);
  assert.match(h.localStorage.getItem('test-pending:server:u:tab1'), /작성한 메모/);
  const reloaded = harness(h.localStorage); reloaded.remote.value.projects[0].title = '팀 제목 변경';
  await reloaded.run('loadRemoteDashboardState()');
  assert.equal(reloaded.run('state.projects[0].memo'), '작성한 메모');
  assert.equal(await reloaded.run('saveRemoteDashboardState()'), true);
  assert.equal(reloaded.remote.value.projects[0].title, '팀 제목 변경');
  assert.equal(reloaded.remote.value.projects[0].memo, '작성한 메모');
  assert.equal(reloaded.localStorage.getItem('test-pending:server:u:tab1'), null);
});

test('in-flight typing is saved by a second serialized write', async () => {
  const h = harness(); await h.run('loadRemoteDashboardState()');
  h.run('state.projects[0].memo="입력1"; queueRemoteSave()');
  let release, started;
  const began = new Promise(resolve => { started = resolve; });
  h.remote.beforeWrite = async () => { h.remote.beforeWrite = null; started(); await new Promise(resolve => { release = resolve; }); };
  const saving = h.run('saveRemoteDashboardState()'); await began;
  h.run('state.projects[0].memo="입력2"; queueRemoteSave()'); release();
  assert.equal(await saving, true);
  assert.equal(h.remote.value.projects[0].memo, '입력2'); assert.equal(h.remote.writes, 2);
  assert.equal(h.run('remotePending'), false); assert.equal(h.run('syncStatus'), 'saved');
});

test('failed initial load cannot overwrite remote state with a stale local cache', async () => {
  const h = harness(); h.remote.fail = true; await h.run('loadRemoteDashboardState()');
  assert.equal(h.run('remoteStateLoaded'), false);
  assert.equal(await h.run('saveRemoteDashboardState()'), false); assert.equal(h.remote.writes, 0);
});

test('same-field conflict preserves pending edits when user postpones resolution', async () => {
  const h = harness(); await h.run('loadRemoteDashboardState()');
  h.run('state.projects[0].memo="내 메모"; queueRemoteSave()'); h.remote.value.projects[0].memo = '팀 메모';
  assert.equal(await h.run('saveRemoteDashboardState()'), false);
  assert.equal(h.run('syncStatus'), 'conflict'); assert.equal(h.remote.writes, 0);
  assert.equal(h.run('state.projects[0].memo'), '내 메모');
  assert.match(h.localStorage.getItem('test-pending:server:u:tab1'), /내 메모/);
});

function quotaStorage(limit) {
  const data = storage(), write = data.setItem;
  Object.defineProperty(data, 'setItem', { value(key, value) {
    const bytes = Object.keys(this).filter(k => k !== key).reduce((sum, k) => sum + 2 * (k.length + this[k].length), 0) + 2 * (key.length + value.length);
    if (bytes > limit) { const error = new Error('Quota'); error.name = 'QuotaExceededError'; throw error; }
    write.call(this, key, value);
  } });
  return data;
}

test('a 2.1 MiB dashboard exceeds 5 MiB with the old full recovery copies but compact recovery saves', async () => {
  const data = quotaStorage(5 * 1024 * 1024), h = harness(data);
  h.remote.value.archive = 'x'.repeat(1100000);
  await h.run('loadRemoteDashboardState()');
  assert.equal(data.getItem('test'), null);
  // Simulate the old cache to reproduce its storage pressure.
  data.setItem('test', h.run('JSON.stringify(state)'));
  h.run('state.projects[0].memo="추가 입력"');
  assert.throws(() => data.setItem('test-pending:server:u:tab1', h.run('JSON.stringify({base:remoteBase,local:state})')), { name: 'QuotaExceededError' });
  h.run('queueRemoteSave()');
  assert.ok(data.getItem('test-pending:server:u:tab1').length < 1000);
  data.removeItem('test');
  assert.equal(h.run('browserStorageFailure'), null);
  assert.equal(await h.run('saveRemoteDashboardState()'), true);
  assert.equal(h.remote.value.projects[0].memo, '추가 입력');
  assert.equal(data.getItem('test'), null);
});

test('exhausted browser storage does not stop server saves or report a false server failure', async () => {
  const data = quotaStorage(0), h = harness(data);
  await h.run('loadRemoteDashboardState()');
  h.run('state.projects[0].memo="서버에는 저장해야 하는 메모"; queueRemoteSave()');
  assert.equal(h.run('browserStorageFailure'), 'storage-quota');
  assert.equal(h.run('remoteSaveTimer'), 1, 'automatic server save is still scheduled');
  assert.equal(await h.run('saveRemoteDashboardState()'), true);
  assert.equal(h.remote.value.projects[0].memo, '서버에는 저장해야 하는 메모');
  assert.equal(h.run('remotePending'), false);
  assert.equal(h.run('browserStorageFailure'), null);
  assert.equal(h.run('syncStatus'), 'saved');
});

test('browser quota plus offline failure retains in-memory input and warns that recovery is unavailable', async () => {
  const h = harness(quotaStorage(0)); await h.run('loadRemoteDashboardState()');
  h.run('state.projects[0].memo="백업이 필요한 메모"; queueRemoteSave()'); h.remote.fail = true;
  assert.equal(await h.run('saveRemoteDashboardState()'), false);
  assert.equal(h.run('remotePending'), true);
  assert.equal(h.run('browserStorageFailure'), 'storage-quota');
  assert.equal(h.run('state.projects[0].memo'), '백업이 필요한 메모');
});

test('legacy full recovery snapshots migrate safely after a successful server save', async () => {
  const data = storage(), b = initial(), l = initial(); l.projects[0].memo = '이전 업데이트 미저장 메모';
  data.setItem('test-pending:server:u:tab1', JSON.stringify({ base: b, local: l }));
  const h = harness(data); h.remote.value.projects[0].title = '팀 변경 제목';
  await h.run('loadRemoteDashboardState()');
  assert.equal(JSON.parse(data.getItem('test-pending:server:u:tab1')).version, 2);
  assert.equal(await h.run('saveRemoteDashboardState()'), true);
  assert.equal(h.remote.value.projects[0].memo, '이전 업데이트 미저장 메모');
  assert.equal(h.remote.value.projects[0].title, '팀 변경 제목');
  assert.equal(data.getItem('test-pending:server:u:tab1'), null);
});

test('a failed optional cache write or cleanup does not turn a confirmed save into failure', async () => {
  const data = storage(), originalWrite = data.setItem;
  Object.defineProperty(data, 'setItem', { value(key, value) {
    if (key === 'test') { const error = new Error('quota'); error.name = 'QuotaExceededError'; throw error; }
    originalWrite.call(this, key, value);
  } });
  Object.defineProperty(data, 'removeItem', { value() { const error = new Error('blocked'); error.name = 'SecurityError'; throw error; } });
  const h = harness(data); await h.run('loadRemoteDashboardState()');
  h.run('state.projects[0].memo="확인된 저장"; queueRemoteSave()');
  assert.equal(await h.run('saveRemoteDashboardState()'), true);
  assert.equal(h.remote.value.projects[0].memo, '확인된 저장');
  assert.equal(h.run('remotePending'), false); assert.equal(h.run('syncStatus'), 'saved');
});

test('storage denial and serialization errors are not classified as insufficient device space', async () => {
  const h = harness();
  assert.equal(h.run('browserStorageErrorKind({name:"SecurityError"})'), 'storage-blocked');
  assert.equal(h.run('browserStorageErrorKind({name:"TypeError"})'), 'storage-error');
  assert.equal(h.run('browserStorageErrorKind({name:"QuotaExceededError"})'), 'storage-quota');
});

test('the status text does not claim offline data is backed up when the browser write failed', async () => {
  const h = harness(quotaStorage(0)); await h.run('loadRemoteDashboardState()');
  const nodes = { '[data-save-label]': {}, '[data-save-retry]': {}, '[data-save-backup]': {} };
  const bar = { dataset: {}, querySelector: key => nodes[key] };
  h.ctx.document.getElementById = () => ({});
  h.ctx.document.querySelectorAll = () => [bar];
  h.ctx.showToast = () => {};
  h.ctx.currentUser = () => ({ id: 'u' });
  h.run('state.projects[0].memo="미저장"; queueRemoteSave(); actualSetSyncStatus("offline")');
  assert.match(nodes['[data-save-label]'].textContent, /브라우저 저장 한도 초과/);
  assert.match(nodes['[data-save-label]'].textContent, /내용 백업/);
  assert.doesNotMatch(nodes['[data-save-label]'].textContent, /기기 저장 공간 부족|보관 중/);
  assert.equal(nodes['[data-save-backup]'].hidden, false);
  await h.run('saveRemoteDashboardState()'); h.run('actualSetSyncStatus("saved")');
  assert.equal(nodes['[data-save-label]'].textContent, '저장 완료');
  assert.equal(nodes['[data-save-backup]'].hidden, true);
});

test('browser storage access denial still permits loading and saving server data', async () => {
  const data = storage();
  for (const key of ['getItem', 'setItem']) Object.defineProperty(data, key, { value() { const error = new Error('blocked'); error.name = 'SecurityError'; throw error; } });
  const h = harness(data); await h.run('loadRemoteDashboardState()');
  assert.equal(h.run('remoteStateLoaded'), true);
  h.run('state.projects[0].memo="저장 차단 환경의 수정"; queueRemoteSave()');
  assert.equal(h.run('browserStorageFailure'), 'storage-blocked');
  assert.equal(await h.run('saveRemoteDashboardState()'), true);
  assert.equal(h.remote.value.projects[0].memo, '저장 차단 환경의 수정');
});

function profileHarness(localStorage = storage(), remoteSeed) {
  const initialData = remoteSeed || {
    projects: [{ id: 'p', title: '영상', memo: '초안' }],
    users: [{ id: 'u', name: '사용자', avatarPath: '' }],
    currentUser: 'u'
  };
  const remote = { value: structuredClone(initialData), version: '2026-12-29T00:00:00.000Z', fail: false, writes: 0 };
  const stripServerSecrets = (data) => {
    const next = structuredClone(data);
    if (Array.isArray(next.users)) {
      next.users = next.users.map(({ phone, avatarUrl, avatar_url, ...rest }) => rest);
    }
    return next;
  };
  const client = { from() {
    let row = null, expected;
    return {
      select() {
        if (!row) return this;
        return (async () => {
          if (remote.fail) return { error: new Error('offline') };
          if (expected && expected !== remote.version) return { data: [] };
          remote.value = stripServerSecrets(row.data);
          remote.version = row.updated_at;
          remote.writes++;
          return { data: [{ updated_at: remote.version }] };
        })();
      },
      eq(key, value) { if (key === 'updated_at') expected = value; return this; },
      async maybeSingle() { return remote.fail ? { error: new Error('offline') } : { data: { data: structuredClone(remote.value), updated_at: remote.version } }; },
      update(value) { row = value; return this; },
      insert(value) { row = value; return this; }
    };
  } };
  let conflicts = 0;
  const ctx = vm.createContext({
    localStorage, sessionStorage: storage(), crypto: { randomUUID: () => 'tab1' }, structuredClone, console: { warn() {} },
    window: { DashboardSync: require('../lib/dashboard-sync.js') }, navigator: { onLine: true }, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
    document: { activeElement: { matches: () => true } },
    getSupabaseClient: () => client,
    normalizeState: (value) => {
      const next = structuredClone(value);
      if (Array.isArray(next.users)) {
        next.users = next.users.map((u) => ({ ...u, phone: u.phone || '', avatarPath: u.avatarPath || '', avatarUrl: u.avatarUrl || '' }));
      }
      return next;
    },
    migrateOwnerState: (value) => value,
    resetActivityAuditSnapshot() {},
    onConflict: () => { conflicts++; }
  });
  vm.runInContext(`
    const STORAGE_KEY='test'; const SUPABASE_URL='server'; const SUPABASE_ENABLED=true; const DASHBOARD_STATE_ROW_ID='main';
    let currentProfile={id:'u', name:'사용자', approved:true, phone:'010-0000-0001', avatarPath:'', avatarUrl:''};
    let remoteStateLoaded=false, remoteSaveTimer=null, isRemoteHydrating=false, sharedGuestMode=false, monthlyReportSharedPromptSnapshot='';
    let state=${JSON.stringify(initialData)};
    function mergeProfileUser(profile) {
      const idx = state.users.findIndex((item) => item.id === profile.id);
      if (idx >= 0) state.users[idx] = { ...state.users[idx], ...profile };
      else state.users.push({ ...profile });
      state.currentUser = profile.id;
    }
  `, ctx);
  vm.runInContext(source.slice(source.indexOf('let remoteBase ='), source.indexOf('async function fetchSharedLinkPayload()')), ctx);
  vm.runInContext('setSyncStatus = (status) => { syncStatus = status; }; resolveSyncConflicts = async () => { onConflict(); return ""; };', ctx);
  return { ctx, remote, localStorage, get conflicts() { return conflicts; }, run: (js) => vm.runInContext(js, ctx) };
}

test('photo upload, replacement, deletion, regular edits, and relogin never trigger false sync conflicts', async () => {
  const h = profileHarness();
  await h.run('loadRemoteDashboardState()');

  // 1) Register profile photo (temporary signed URL + path)
  h.run('currentProfile.avatarPath="u/photo-1.webp"; currentProfile.avatarUrl="https://example.invalid/signed-1"; mergeProfileUser(currentProfile); queueRemoteSave()');
  assert.equal(await h.run('saveRemoteDashboardState()'), true);
  assert.equal(h.conflicts, 0);
  assert.equal(h.run('syncStatus'), 'saved');
  assert.equal(h.remote.value.users[0].avatarPath, 'u/photo-1.webp');
  assert.equal('avatarUrl' in h.remote.value.users[0], false);
  assert.equal('phone' in h.remote.value.users[0], false);
  assert.equal(h.run('state.users[0].avatarUrl'), 'https://example.invalid/signed-1');

  // 2) Regular business data edit right after photo registration
  h.run('state.projects[0].memo="일반 업무 수정"; queueRemoteSave()');
  assert.equal(await h.run('saveRemoteDashboardState()'), true);
  assert.equal(h.conflicts, 0);
  assert.equal(h.remote.value.projects[0].memo, '일반 업무 수정');

  // 3) Replace photo with a new signed URL
  h.run('currentProfile.avatarPath="u/photo-2.webp"; currentProfile.avatarUrl="https://example.invalid/signed-2"; mergeProfileUser(currentProfile); queueRemoteSave()');
  assert.equal(await h.run('saveRemoteDashboardState()'), true);
  assert.equal(h.conflicts, 0);
  assert.equal(h.remote.value.users[0].avatarPath, 'u/photo-2.webp');

  // 4) Relogin with fresh signed URL and edit business data
  const relogin = profileHarness(h.localStorage, h.remote.value);
  relogin.run('currentProfile.avatarPath="u/photo-2.webp"; currentProfile.avatarUrl="https://example.invalid/signed-3"; currentProfile.phone="010-0000-0009";');
  await relogin.run('loadRemoteDashboardState()');
  assert.equal(relogin.run('state.users[0].avatarUrl'), 'https://example.invalid/signed-3');
  relogin.run('state.projects[0].memo="재로그인 후 수정"; queueRemoteSave()');
  assert.equal(await relogin.run('saveRemoteDashboardState()'), true);
  assert.equal(relogin.conflicts, 0);
  assert.equal(relogin.remote.value.projects[0].memo, '재로그인 후 수정');

  // 5) Delete photo
  relogin.run('currentProfile.avatarPath=""; currentProfile.avatarUrl=""; mergeProfileUser(currentProfile); queueRemoteSave()');
  assert.equal(await relogin.run('saveRemoteDashboardState()'), true);
  assert.equal(relogin.conflicts, 0);
  assert.equal(relogin.remote.value.users[0].avatarPath, '');
  assert.equal(relogin.run('state.users[0].avatarUrl'), '');

  // 6) Real concurrent work edit conflict still triggers the confirmation dialog
  relogin.run('state.projects[0].memo="내 편집"; queueRemoteSave()');
  relogin.remote.value.projects[0].memo = '팀원 편집';
  assert.equal(await relogin.run('saveRemoteDashboardState()'), false);
  assert.equal(relogin.conflicts, 1);
  assert.equal(relogin.run('syncStatus'), 'conflict');
});

test('recovery journal with stale avatarUrl/phone preserves real work edits and clears fake-only journals', async () => {
  // Case 1: Mixed journal (real work edit + stale avatarUrl/phone diff)
  const data1 = storage();
  data1.setItem('test-pending:server:u:tab1', JSON.stringify({
    version: 2,
    changes: [
      { path: ['projects', 'p'], base: { id: 'p', title: '영상', memo: '초안' }, local: { id: 'p', title: '영상', memo: '미저장 업무 메모' } },
      { path: ['users', 'u'], base: { id: 'u', name: '사용자', avatarPath: '', avatarUrl: '', phone: '' }, local: { id: 'u', name: '사용자', avatarPath: '', avatarUrl: 'https://example.invalid/stale', phone: '010-0000-0001' } }
    ]
  }));
  const h1 = profileHarness(data1);
  await h1.run('loadRemoteDashboardState()');
  assert.equal(h1.run('remotePending'), true);
  assert.equal(h1.run('state.projects[0].memo'), '미저장 업무 메모');
  assert.equal(await h1.run('saveRemoteDashboardState()'), true);
  assert.equal(h1.conflicts, 0);
  assert.equal(h1.remote.value.projects[0].memo, '미저장 업무 메모');
  assert.equal(data1.getItem('test-pending:server:u:tab1'), null);

  // Case 2: Fake-only journal (only avatarUrl/phone diff, no real shared change)
  const data2 = storage();
  data2.setItem('test-pending:server:u:tab1', JSON.stringify({
    version: 2,
    changes: [
      { path: ['users', 'u'], base: { id: 'u', name: '사용자', avatarPath: '', avatarUrl: '', phone: '' }, local: { id: 'u', name: '사용자', avatarPath: '', avatarUrl: 'https://example.invalid/stale-only', phone: '010-0000-0002' } }
    ]
  }));
  const h2 = profileHarness(data2);
  await h2.run('loadRemoteDashboardState()');
  assert.equal(h2.run('remotePending'), false);
  assert.equal(h2.run('syncStatus'), 'saved');
  assert.equal(data2.getItem('test-pending:server:u:tab1'), null);
});
