const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
function fn(name) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name} 함수가 있어야 합니다`);
  const end = source.indexOf('\nfunction ', start + 1);
  return source.slice(start, end < 0 ? undefined : end);
}

test('관리자 화면 비밀번호(코드에 그대로 있던 값)와 입력창이 없다 — 관리자 여부는 계정 권한으로만 판단', () => {
  assert.doesNotMatch(source, /ADMIN_PASSWORD|isAdminUnlocked|adminUnlockBtn|adminPassword/);
  assert.doesNotMatch(html, /adminPassword|adminUnlockBtn|비밀번호: 0000/);
  assert.match(fn('renderAdmin'), /if \(!isAdminUser\(\)\) \{/);
});

test('Supabase 라이브러리는 정확한 버전과 무결성 해시로 불러온다', () => {
  const tag = html.match(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@[^"]+"[^>]*><\/script>/);
  assert.ok(tag, 'supabase-js 스크립트 태그');
  assert.match(tag[0], /supabase-js@\d+\.\d+\.\d+\/dist\/umd\/supabase\.js"/, '버전 고정');
  assert.match(tag[0], /integrity="sha384-[A-Za-z0-9+/=]{64}"/);
  assert.match(tag[0], /crossorigin="anonymous"/);
});

function normalizeUsersIn(isLocal, users) {
  const ctx = vm.createContext({ structuredClone });
  vm.runInContext(`var IS_LOCAL_ENV = ${isLocal}; var sampleData = { users: [] };`, ctx);
  vm.runInContext(fn('normalizeUsers'), ctx);
  return JSON.parse(vm.runInContext(`JSON.stringify(normalizeUsers(${JSON.stringify(users)}))`, ctx));
}

test('배포 환경에서는 팀 데이터의 계정 목록에 비밀번호를 남기지 않는다', () => {
  const users = [{ id: 'u1', username: 'kim', password: 'secret', role: 'user' }];
  const deployed = normalizeUsersIn(false, users);
  assert.ok(deployed.every((user) => !('password' in user)), JSON.stringify(deployed));
  assert.ok(deployed.some((user) => user.username === 'videoadmin'));
  const local = normalizeUsersIn(true, users);
  assert.equal(local.find((user) => user.id === 'u1').password, 'secret', '로컬 개발에서는 그대로');
});

test('배포 화면에서 Supabase를 못 불러오면 예전 로컬 계정 로그인을 막는다', () => {
  const login = source.slice(source.indexOf('async function login('), source.indexOf('\nfunction ', source.indexOf('async function login(')));
  const supabaseBranch = login.indexOf('if (SUPABASE_ENABLED) {');
  const guard = login.indexOf('if (!IS_LOCAL_ENV) {\n    // Supabase를 불러오지 못한');
  const localLookup = login.indexOf('item.password === password');
  assert.ok(supabaseBranch > 0 && guard > supabaseBranch && localLookup > guard, '순서: Supabase 로그인 → 배포 환경 차단 → 로컬 계정 확인');
});
