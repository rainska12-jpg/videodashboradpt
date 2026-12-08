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

// 아주 작은 가짜 DOM: renderCalendar가 쓰는 요소만 흉내 낸다.
function element(id) {
  const classes = new Set();
  const attrs = {};
  return {
    id, innerHTML: '', textContent: '', hidden: false, value: '', checked: false, dataset: {},
    classList: { toggle(name, on) { if (on) classes.add(name); else classes.delete(name); }, remove(name) { classes.delete(name); }, contains: (name) => classes.has(name) },
    setAttribute(name, value) { attrs[name] = value; }, getAttribute: (name) => attrs[name]
  };
}

function harness({ today = '2026-12-08', calendarDate = '2026-12-01', events = {} } = {}) {
  const els = {};
  for (const id of ['calendarTitle', 'calendarBoard', 'calendarGrid', 'calendarSearchInput', 'calendarSearchClear', 'calendarSearchStatus', 'prevMonth', 'nextMonth', 'calendarHideRecurring', 'calendarOwnerFilters']) els[id] = element(id);
  const viewButtons = ['month', 'week', 'list'].map((view) => Object.assign(element(), { dataset: { calendarView: view } }));
  const RealDate = Date;
  const fixedNow = new RealDate(`${today}T10:00:00`).getTime();
  class FakeDate extends RealDate { constructor(...args) { super(...(args.length ? args : [fixedNow])); } static now() { return fixedNow; } }
  const ctx = vm.createContext({ console, Intl, Date: FakeDate });
  ctx.$ = (selector) => els[selector.replace('#', '')] || null;
  ctx.$$ = (selector) => (selector === '[data-calendar-view]' ? viewButtons : []);
  ctx.eventsByDate = events;
  vm.runInContext(`
    var saved = {};
    var names = { kim: '김PD', lee: '이PD' };
    var calendarDate = new Date('${calendarDate}T00:00:00');
    var calendarFilters = { video: true, work: true, staff: true, schedule: true };
    var calendarOwnerFilters = {}, calendarHideRecurring = false;
    function dateKey(date) { return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0'); }
    function esc(value) { return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;'); }
    function ownerNames(ids) { return ids.map((id) => names[id]).filter(Boolean); }
    function koreanHolidayName(key) { return key.endsWith('12-25') ? '성탄절' : ''; }
    function calendarEventClass(event) { return event.source + (event.allDay === false ? ' is-timed' : ' is-all-day'); }
    function formatTimeRange(event) { return event.allDay === false ? event.startTime : '종일'; }
    function projectEventsForDate(key) { return eventsByDate[key] || []; }
    function renderOwnerFilterChecks() {}
    function renderStaffCalendarDetail() {}
    function saveViewPrefs(values) { Object.assign(saved, values); }
  `, ctx);
  vm.runInContext(source.match(/const DESKTOP_CALENDAR_VIEWS = .*\n/)[0].replace('const ', 'var '), ctx);
  vm.runInContext('var desktopCalendarView = "month", desktopCalendarSearch = "";', ctx);
  for (const name of ['calendarEventMatchesSearch', 'desktopCalendarEventsForDate', 'desktopCalendarWeekStart', 'desktopCalendarRange', 'desktopCalendarTitle',
    'desktopCalendarEventButton', 'desktopCalendarDayCell', 'desktopCalendarListMarkup', 'syncDesktopCalendarToolbar', 'renderCalendar',
    'setDesktopCalendarView', 'moveDesktopCalendarPeriod', 'setDesktopCalendarSearch']) {
    vm.runInContext(fn(name), ctx);
  }
  const run = (code) => vm.runInContext(code, ctx);
  return { run, els, viewButtons };
}

const sample = {
  '2026-12-08': [
    { id: 'e1', source: 'schedule', label: '주간 회의', allDay: false, startTime: '10:00', owners: ['kim'], location: '3층 회의실', scheduleId: 's1' },
    { id: 'e2', source: 'project', label: '총회 홍보영상 최종', allDay: true, owners: ['lee'], parentTitle: '총회 홍보영상', projectId: 'p1', field: 'finalDate' }
  ],
  '2026-12-25': [{ id: 'e3', source: 'staff', label: '성탄 예배 송출', allDay: true, owners: ['kim', 'lee'], memo: '중계차 준비', staffEventId: 'st1' }],
  '2026-11-30': [{ id: 'e4', source: 'work', label: '월말 보고', allDay: true, owners: ['lee'], workId: 'w1' }]
};

test('월 보기는 예전처럼 42칸을 그리고 이번 달 밖의 날은 흐리게 표시한다', () => {
  const { run, els } = harness({ events: sample });
  run('renderCalendar()');
  const grid = els.calendarGrid.innerHTML;
  assert.equal((grid.match(/class="calendar-day /g) || []).length, 42);
  assert.equal(els.calendarTitle.textContent, '2026년 12월 일정');
  assert.match(grid, /is-muted\s+"?[^"]*" data-calendar-date="2026-11-30"/);
  assert.match(grid, /draggable="true"/, '월 보기에서는 끌어서 날짜 이동이 그대로 된다');
  assert.match(grid, /<span class="event-time">10:00<\/span><span>주간 회의<\/span>/);
  assert.equal(els.calendarBoard.getAttribute('data-calendar-view'), 'month');
});

test('검색은 제목·담당자·장소·메모·상위 영상명으로 걸러진다', () => {
  const { run, els } = harness({ events: sample });
  for (const [query, ids] of [['회의실', ['s1']], ['이pd', ['p1', 'st1']], ['중계차', ['st1']], ['총회 홍보', ['p1']], ['없는말', []]]) {
    run(`setDesktopCalendarSearch(${JSON.stringify(query)})`);
    const grid = els.calendarGrid.innerHTML;
    for (const id of ['s1', 'p1', 'st1']) {
      const shown = grid.includes(`"${id}"`);
      assert.equal(shown, ids.includes(id), `${query} → ${id}`);
    }
  }
  run("setDesktopCalendarSearch('이PD')");
  assert.equal(els.calendarSearchStatus.hidden, false);
  assert.equal(els.calendarSearchStatus.textContent, '‘이PD’ 검색 결과 2건', '이번 달 안의 일정만 센다(11/30 월말 보고 제외)');
  assert.equal(els.calendarSearchClear.hidden, false);
  run("setDesktopCalendarSearch('')");
  assert.equal(els.calendarSearchStatus.hidden, true);
  assert.equal(els.calendarSearchClear.hidden, true);
});

test('주 보기: 이번 달을 보고 있으면 오늘이 든 주로 가고, 앞뒤 버튼은 한 주씩 움직인다', () => {
  const { run, els, viewButtons } = harness({ events: sample });
  run("setDesktopCalendarView('week')");
  assert.equal(run('saved.desktopCalendarView'), 'week');
  assert.equal(els.calendarTitle.textContent, '2026년 12월 6일 – 12일');
  const grid = els.calendarGrid.innerHTML;
  assert.equal((grid.match(/class="calendar-day /g) || []).length, 7);
  assert.doesNotMatch(grid, /is-muted/);
  assert.match(grid, /data-calendar-date="2026-12-08"/);
  assert.equal(els.calendarGrid.classList.contains('is-week'), true);
  assert.equal(els.prevMonth.getAttribute('aria-label'), '이전 주');
  assert.equal(viewButtons[1].classList.contains('active'), true);
  assert.equal(viewButtons[0].getAttribute('aria-pressed'), 'false');
  run('moveDesktopCalendarPeriod(4)');
  assert.equal(els.calendarTitle.textContent, '2027년 1월 3일 – 9일');
  run('moveDesktopCalendarPeriod(-1)');
  assert.equal(els.calendarTitle.textContent, '2026년 12월 27일 – 2027년 1월 2일', '해가 바뀌는 주');
  assert.equal(run('saved.calendarDate'), '2026-12-29', '보던 날짜에서 주 단위로 이동해 저장');
});

test('다른 달을 보다가 주 보기로 바꾸면 그 달 1일이 든 주를 보여준다', () => {
  const { run, els } = harness({ calendarDate: '2027-03-01', events: sample });
  run("setDesktopCalendarView('week')");
  assert.equal(els.calendarTitle.textContent, '2027년 2월 28일 – 3월 6일');
  run("setDesktopCalendarView('month')");
  assert.equal(els.calendarTitle.textContent, '2027년 3월 일정', '보던 달로 돌아온다');
  run('moveDesktopCalendarPeriod(1)');
  assert.equal(els.calendarTitle.textContent, '2027년 4월 일정');
  assert.equal(els.prevMonth.getAttribute('aria-label'), '이전 달');
});

test('목록 보기: 이번 달 일정이 있는 날만 날짜순으로, 시간·담당자·장소까지 보여준다', () => {
  const { run, els } = harness({ events: sample });
  run("setDesktopCalendarView('list')");
  const grid = els.calendarGrid.innerHTML;
  assert.equal(els.calendarTitle.textContent, '2026년 12월 일정 목록');
  assert.equal((grid.match(/class="calendar-list-day/g) || []).length, 2, '11/30은 이번 달이 아니라 빠진다');
  assert.ok(grid.indexOf('data-calendar-date="2026-12-08"') < grid.indexOf('data-calendar-date="2026-12-25"'));
  assert.match(grid, /오늘/);
  assert.match(grid, /성탄절/);
  assert.match(grid, /<span class="event-time">10:00<\/span><span class="calendar-list-event-title">주간 회의<\/span><small>김PD · 3층 회의실<\/small>/);
  assert.match(grid, /<small>총회 홍보영상 · 이PD<\/small>/, '상위 영상명이 제목과 다르면 보여준다');
  assert.match(grid, /draggable="false"/, '목록에서는 끌기 대신 눌러서 연다');
  assert.match(grid, /class="calendar-list-add" data-calendar-date="2026-12-08"/, '날짜별 일정 추가 버튼');
  assert.equal(els.calendarGrid.classList.contains('is-list'), true);
  assert.equal(els.calendarGrid.classList.contains('is-week'), false);
  run("setDesktopCalendarSearch('없는말')");
  assert.match(els.calendarGrid.innerHTML, /검색 결과가 없습니다/);
});

test('목록에 들어가는 값은 이스케이프된다', () => {
  const { run, els } = harness({ events: { '2026-12-09': [{ id: 'x', source: 'schedule', label: '<img src=x onerror=alert(1)>', allDay: true, owners: [], location: '"><b>' }] } });
  run("setDesktopCalendarView('list')");
  assert.doesNotMatch(els.calendarGrid.innerHTML, /<img|<b>/);
  run("setDesktopCalendarView('month')");
  assert.doesNotMatch(els.calendarGrid.innerHTML, /<img/);
});

test('모르는 보기 이름은 무시하고, 같은 보기를 다시 누르면 아무 일도 없다', () => {
  const { run } = harness({ events: sample });
  run("setDesktopCalendarView('year')");
  assert.equal(run('desktopCalendarView'), 'month');
  run("setDesktopCalendarView('month')");
  assert.equal(run('saved.desktopCalendarView'), undefined);
});

test('PC 화면·모바일이 같은 검색 조건을 쓰고, 버튼·검색창이 연결되어 있다', () => {
  assert.match(fn('mobileCalendarEventMatches'), /return calendarEventMatchesSearch\(event, query\);/);
  assert.match(html, /id="calendarSearchInput" type="search"/);
  for (const view of ['month', 'week', 'list']) assert.match(html, new RegExp(`data-calendar-view="${view}"`));
  assert.match(html, /id="calendarSearchStatus"/);
  assert.match(source, /\$\("#prevMonth"\)\.addEventListener\("click", \(\) => moveDesktopCalendarPeriod\(-1\)\);/);
  assert.match(source, /\$\("#nextMonth"\)\.addEventListener\("click", \(\) => moveDesktopCalendarPeriod\(1\)\);/);
  assert.match(source, /\$\("#calendarSearchInput"\)\?\.addEventListener\("input", \(event\) => setDesktopCalendarSearch\(event\.target\.value\)\);/);
  assert.match(source, /let desktopCalendarView = DESKTOP_CALENDAR_VIEWS\.some/);
  assert.doesNotMatch(source, /desktopCalendarSearch = viewPref/, '검색어는 저장하지 않아 다음에 열 때 일정이 숨어 있지 않다');
});
