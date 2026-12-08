const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const nav = html.slice(html.indexOf('<nav class="nav"'), html.indexOf('</nav>', html.indexOf('<nav class="nav"')));
function fn(name) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name} 함수가 있어야 합니다`);
  const end = source.indexOf('\nfunction ', start + 1);
  return source.slice(start, end < 0 ? undefined : end);
}

test('PC 메뉴는 개요 + 제작·일정·팀 묶음이고, 방송실은 메뉴에서 빠져 캘린더 안 탭이 된다', () => {
  const order = [...nav.matchAll(/data-view="(\w+)"|nav-group-label">([^<]+)</g)].map((m) => m[1] || `[${m[2]}]`);
  assert.deepEqual(order, ['overview', '[제작]', 'projects', 'works', 'tasks', '[일정]', 'calendar', '[팀]', 'board', 'admin']);
  assert.match(nav, /<span>캘린더<\/span>/);
  assert.match(nav, /<span>관리자<\/span>/);
  assert.doesNotMatch(nav, /data-view="studio"/);
  assert.match(nav, /class="nav-item hidden" data-view="admin"/, '관리자 메뉴는 처음엔 숨김');
});

test('캘린더·방송실 화면 위에 같은 탭이 있고 각 화면에서 자기 탭이 선택돼 있다', () => {
  for (const [view, active] of [['calendarView', 'calendar'], ['studioView', 'studio']]) {
    const start = html.indexOf(`<section id="${view}"`);
    const tabs = html.slice(start, html.indexOf('</div>', start));
    assert.match(tabs, /class="schedule-tabs" role="tablist"/, view);
    assert.match(tabs, new RegExp(`data-schedule-tab="${active}" aria-selected="true" class="active"`), view);
    assert.match(tabs, /data-schedule-tab="calendar"[^>]*>전체 일정</);
    assert.match(tabs, /data-schedule-tab="studio"[^>]*>방송실</);
  }
  assert.match(source, /\$\$\("\[data-schedule-tab\]"\)\.forEach\(\(button\) => button\.addEventListener\("click", \(\) => setView\(button\.dataset\.scheduleTab\)\)\);/);
});

function fakeEl(dataset = {}) {
  const classes = new Set();
  return { dataset, textContent: '', classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)), contains: (c) => classes.has(c) } };
}

test('방송실 화면(알림·링크로 바로 열어도)에서는 캘린더 메뉴가 켜지고 제목은 "캘린더 · 방송실"', () => {
  const views = Object.fromEntries(['overview', 'projects', 'works', 'tasks', 'calendar', 'studio', 'board', 'admin'].map((v) => [v, fakeEl()]));
  const navItems = ['overview', 'projects', 'works', 'tasks', 'calendar', 'board', 'admin'].map((v) => fakeEl({ view: v }));
  const els = { viewEyebrow: fakeEl(), viewTitle: fakeEl(), main: fakeEl() };
  const ctx = vm.createContext({ location: { hash: '' } });
  ctx.$ = (sel) => (sel === '.main' ? els.main : sel.endsWith('View') ? views[sel.slice(1, -4)] : els[sel.slice(1)]);
  ctx.$$ = (sel) => (sel === '.view' ? Object.values(views) : navItems);
  vm.runInContext(source.match(/const NAV_PARENT_VIEW = .*\n/)[0].replace('const ', 'var '), ctx);
  vm.runInContext(fn('setView'), ctx);
  vm.runInContext('setView("studio")', ctx);
  assert.equal(navItems.find((b) => b.dataset.view === 'calendar').classList.contains('active'), true);
  assert.equal(navItems.filter((b) => b.classList.contains('active')).length, 1);
  assert.equal(els.viewTitle.textContent, '캘린더 · 방송실');
  assert.equal(ctx.location.hash, 'studio', '주소(#studio)와 예전 바로가기는 그대로');
  assert.equal(views.studio.classList.contains('active'), true);
  vm.runInContext('setView("calendar")', ctx);
  assert.equal(els.viewTitle.textContent, '캘린더');
  assert.equal(navItems.find((b) => b.dataset.view === 'calendar').classList.contains('active'), true);
});

test('관리자 메뉴는 관리자 계정에만 보인다', () => {
  assert.match(fn('renderAuth'), /\$\('\.nav-item\[data-view="admin"\]'\)\?\.classList\.toggle\("hidden", !isAdminUser\(\)\);/);
});
