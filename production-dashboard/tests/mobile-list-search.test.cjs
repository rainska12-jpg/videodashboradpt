const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
function fn(name) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name} 함수가 있어야 합니다`);
  const end = source.indexOf('\nfunction ', start + 1);
  return source.slice(start, end < 0 ? undefined : end);
}

function harness() {
  const ctx = vm.createContext({ console });
  vm.runInContext(`
    var saved = {};
    var state = {
      projects: [
        { id: 'p1', title: '총회 홍보영상', type: '홍보영상', client: '총회', status: '편집', owners: ['kim'], broadcastCompleted: false, finalDate: '2026-12-10' },
        { id: 'p2', title: '지파 인터뷰', type: '인터뷰', client: '지파', status: '촬영', owners: ['lee'], broadcastCompleted: false, finalDate: '2026-12-09' },
        { id: 'p3', title: '총회 행사 스케치', type: '스케치', client: '총회', status: '방영완료', owners: ['lee'], broadcastCompleted: true, finalDate: '2026-11-01' }
      ],
      works: [
        { id: 'w1', title: '방송실 장비 점검', type: '운영', client: '교회', status: '진행', owners: ['kim'], finalDate: '2026-12-12' },
        { id: 'w2', title: '월말 보고서', type: '보고', client: '총회', status: '완료', owners: ['lee'], finalDate: '2026-11-30' }
      ]
    };
    var names = { kim: '김PD', lee: '이PD' };
    var projectSearchQuery = '', workSearchQuery = '', mobileTaskSearch = '';
    var projectFilters = { type: '', client: '', status: '' };
    var projectHideDone = true, workHideDone = true;
    var projectSort = { key: 'title', direction: 'asc' }, workSort = { key: 'title', direction: 'asc' };
    var mobileTaskFilter = 'all', mobileTaskOwner = '', mobileTaskHideDone = false, mobileTaskSort = 'due';
    function esc(value) { return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;'); }
    function ownersLabel(item) { return (item.owners || []).map((id) => names[id]).join(', '); }
    function workOwnersLabel(item) { return ownersLabel(item); }
    function taskOwners(task) { return task.owners || []; }
    function taskOwnersLabel(task) { return ownersLabel(task); }
    function saveViewPrefs(values) { Object.assign(saved, values); }
    function projectSortValue(item, key) { return item[key] || ''; }
    function mobileWorkSortValue(item, key) { return item[key] || ''; }
    function mobileTodayKey() { return '2026-12-08'; }
    function mobileWeekLimitKey() { return '2026-12-14'; }
    function normalizeTaskSort(value) { return value; }
    function compareTaskOverviewItems(a, b) { return String(a.task.dueDate).localeCompare(String(b.task.dueDate)); }
    function taskOverviewItems() {
      return [
        { id: 't1', source: 'project', sourceTitle: '총회 홍보영상', sourceLabel: '영상', task: { text: '자막 수정', detail: '', type: '편집', owners: ['kim'], dueDate: '2026-12-08', done: false } },
        { id: 't2', source: 'work', sourceTitle: '방송실 장비 점검', sourceLabel: '업무', task: { text: '마이크 배터리 교체', detail: '무선 마이크 4대', type: '장비', owners: ['lee'], dueDate: '2026-12-09', done: false } },
        { id: 't3', source: 'work', sourceTitle: '월말 보고서', sourceLabel: '업무', task: { text: '초안 작성', detail: '', type: '문서', owners: ['lee'], dueDate: '2026-12-01', done: true } }
      ];
    }
  `, ctx);
  const groups = source.indexOf('const PROJECT_FILTER_GROUPS = ');
  vm.runInContext(source.slice(groups, source.indexOf('];', groups) + 2).replace('const ', 'var '), ctx);
  for (const name of ['projectMatchesFilters', 'activeProjectFilterCount', 'normalizedSearchQuery', 'projectMatchesSearch', 'workMatchesSearch', 'taskItemMatchesSearch', 'mobileListSearchValue', 'mobileListSearchMarkup', 'mobileListCountLabel', 'mobileListSearchEmpty', 'setMobileListSearch', 'sortedMobileProjects', 'sortedMobileWorks', 'mobileFilteredTasks']) {
    vm.runInContext(fn(name), ctx);
  }
  const constStart = source.indexOf('const MOBILE_LIST_SEARCH = {');
  vm.runInContext(source.slice(constStart, source.indexOf('};', constStart) + 2).replace('const ', 'var '), ctx);
  vm.runInContext('var refreshed = []; function refreshMobileListResults(kind) { refreshed.push(kind); }', ctx);
  const run = (code) => vm.runInContext(code, ctx);
  run.json = (code) => JSON.parse(vm.runInContext(`JSON.stringify(${code})`, ctx));
  return run;
}

test('모바일 영상 목록이 제목·담당자·발주부서로 검색되고 완료 숨김과 함께 적용된다', () => {
  const run = harness();
  run("projectSearchQuery = '총회'");
  assert.deepEqual(run.json('sortedMobileProjects().map((p) => p.id)'), ['p1'], '방영완료 숨김 상태라 p3는 빠진다');
  run('projectHideDone = false');
  assert.deepEqual(run.json('sortedMobileProjects().map((p) => p.id)'), ['p3', 'p1'], '제목순: 행사 < 홍보');
  run("projectSearchQuery = '  이pd '");
  assert.deepEqual(run.json('sortedMobileProjects().map((p) => p.id)'), ['p2', 'p3'], '담당자 이름, 앞뒤 공백·대소문자 무시');
  run("projectSearchQuery = ''");
  assert.equal(run('sortedMobileProjects().length'), 3, '검색어가 없으면 전부');
});

test('모바일 업무 목록이 검색된다', () => {
  const run = harness();
  run("workSearchQuery = '장비'");
  assert.deepEqual(run.json('sortedMobileWorks().map((w) => w.id)'), ['w1']);
  run("workSearchQuery = '총회'");
  assert.deepEqual(run.json('sortedMobileWorks().map((w) => w.id)'), [], '완료 숨김이면 완료된 w2는 빠진다');
});

test('모바일 할 일이 내용·상세·영상/업무명·담당자로 검색되고 다른 필터와 함께 적용된다', () => {
  const run = harness();
  run("mobileTaskSearch = '마이크'");
  assert.deepEqual(run.json('mobileFilteredTasks().visibleItems.map((i) => i.id)'), ['t2']);
  run("mobileTaskSearch = '무선'");
  assert.deepEqual(run.json('mobileFilteredTasks().visibleItems.map((i) => i.id)'), ['t2'], '상세 내용도 검색');
  run("mobileTaskSearch = '홍보영상'");
  assert.deepEqual(run.json('mobileFilteredTasks().visibleItems.map((i) => i.id)'), ['t1'], '영상·업무명으로 검색');
  run("mobileTaskSearch = '이PD'; mobileTaskFilter = 'today'");
  assert.deepEqual(run.json('mobileFilteredTasks().visibleItems.map((i) => i.id)'), [], '오늘 필터와 함께 적용');
  run("mobileTaskFilter = 'all'");
  assert.deepEqual(run.json('mobileFilteredTasks().visibleItems.map((i) => i.id)'), ['t3', 't2']);
  assert.equal(run('mobileFilteredTasks().allItems.length'), 3, '상단 요약 숫자는 검색과 상관없이 전체 기준');
});

test('검색어 입력은 저장되고 목록 부분만 다시 그린다', () => {
  const run = harness();
  run("setMobileListSearch('projects', '총회')");
  run("setMobileListSearch('works', '장비')");
  run("setMobileListSearch('tasks', '마이크')");
  assert.deepEqual(run.json('saved'), { projectSearchQuery: '총회', workSearchQuery: '장비', mobileTaskSearch: '마이크' });
  assert.deepEqual(run.json('refreshed'), ['projects', 'works', 'tasks']);
  run("setMobileListSearch('unknown', 'x')");
  assert.equal(run('refreshed.length'), 3, '모르는 목록은 무시');
});

test('검색창·건수·빈 결과 문구', () => {
  const run = harness();
  assert.match(run("mobileListSearchMarkup('projects')"), /data-mobile-list-search-clear="projects" type="button" aria-label="검색어 지우기" hidden/);
  run(`projectSearchQuery = '"><img src=x onerror=alert(1)>'`);
  const markup = run("mobileListSearchMarkup('projects')");
  assert.doesNotMatch(markup, /<img/, '검색어는 이스케이프된다');
  assert.doesNotMatch(markup, /aria-label="검색어 지우기" hidden/, '검색어가 있으면 지우기 버튼 표시');
  assert.doesNotMatch(run("mobileListSearchEmpty('projects')"), /<img/);
  run("projectSearchQuery = '총회'; workSearchQuery = ''");
  assert.equal(run("mobileListCountLabel('projects', 2)"), '‘총회’ 검색 결과 2건');
  assert.equal(run("mobileListCountLabel('works', 5)"), '총 5건');
  assert.match(run("mobileListSearchEmpty('works')"), /업무가 없습니다/);
  assert.match(run("mobileListSearchEmpty('tasks')"), /할 일이 없습니다/);
});

test('PC 목록도 같은 검색 조건을 쓴다', () => {
  assert.match(fn('renderProjectList'), /projectMatchesSearch\(project, projectSearchQuery\)/);
  assert.match(fn('renderWorkList'), /workMatchesSearch\(work, workSearchQuery\)/);
  assert.match(fn('filteredTaskOverviewItems'), /taskItemMatchesSearch\(item, taskOverviewSearch\)/);
  for (const name of ['renderMobileProjectCards', 'renderMobileWorkCards', 'renderMobileTasks']) {
    assert.match(fn(name), /mobileListSearchMarkup\("(projects|works|tasks)"\)/, `${name}에 검색창`);
  }
  const listen = source.slice(source.indexOf('$("#mobileApp")?.addEventListener("input"'));
  assert.match(listen.slice(0, 400), /setMobileListSearch\(event\.target\.dataset\.mobileListSearch, event\.target\.value\)/);
});
