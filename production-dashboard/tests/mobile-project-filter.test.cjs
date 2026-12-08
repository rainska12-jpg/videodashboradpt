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
function constBlock(name) {
  const start = source.indexOf(`const ${name} = `);
  assert.ok(start >= 0, `${name}이 있어야 합니다`);
  return source.slice(start, source.indexOf('];', start) + 2).replace('const ', 'var ');
}

function harness() {
  const ctx = vm.createContext({ console });
  vm.runInContext(`
    var saved = {}, renders = 0;
    var state = {
      options: { types: ['홍보영상', '인터뷰'], clients: ['총회', '지파'], statuses: ['기획', '편집', '방영완료'] },
      projects: [
        { id: 'p1', title: 'A 홍보', type: '홍보영상', client: '총회', status: '편집', owners: [], broadcastCompleted: false },
        { id: 'p2', title: 'B 인터뷰', type: '인터뷰', client: '지파', status: '기획', owners: [], broadcastCompleted: false },
        { id: 'p3', title: 'C 홍보', type: '홍보영상', client: '지파', status: '편집', owners: [], broadcastCompleted: false },
        { id: 'p4', title: 'D 홍보', type: '홍보영상', client: '총회', status: '방영완료', owners: [], broadcastCompleted: true }
      ]
    };
    var projectFilters = { type: '', client: '', status: '' };
    var projectSearchQuery = '', workSearchQuery = '', mobileTaskSearch = '';
    var projectHideDone = true, projectSort = { key: 'title', direction: 'asc' };
    var mobileProjectFilterOpen = false;
    function esc(value) { return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;'); }
    function ownersLabel() { return ''; }
    function saveViewPrefs(values) { Object.assign(saved, JSON.parse(JSON.stringify(values))); }
    function renderMobileDashboard() { renders++; }
    function projectSortValue(item, key) { return item[key] || ''; }
  `, ctx);
  vm.runInContext(constBlock('PROJECT_FILTER_GROUPS'), ctx);
  for (const name of ['projectMatchesFilters', 'activeProjectFilterCount', 'normalizedSearchQuery', 'projectMatchesSearch', 'sortedMobileProjects',
    'mobileListSearchValue', 'mobileListCountLabel', 'mobileListSearchEmpty', 'mobileProjectFilterOptions', 'mobileProjectFilterTrigger',
    'mobileProjectActiveFiltersMarkup', 'renderMobileProjectFilterSheet', 'setMobileProjectFilter', 'resetMobileProjectFilters']) {
    vm.runInContext(fn(name), ctx);
  }
  const run = (code) => vm.runInContext(code, ctx);
  run.json = (code) => JSON.parse(vm.runInContext(`JSON.stringify(${code})`, ctx));
  return run;
}

test('분류·발주부서·진행상태 필터가 모바일 영상 목록에 함께 적용된다', () => {
  const run = harness();
  run("setMobileProjectFilter('type', '홍보영상')");
  assert.deepEqual(run.json('sortedMobileProjects().map((p) => p.id)'), ['p1', 'p3']);
  run("setMobileProjectFilter('client', '총회')");
  assert.deepEqual(run.json('sortedMobileProjects().map((p) => p.id)'), ['p1']);
  run("setMobileProjectFilter('status', '기획')");
  assert.deepEqual(run.json('sortedMobileProjects().map((p) => p.id)'), []);
  assert.equal(run('activeProjectFilterCount()'), 3);
  run("setMobileProjectFilter('status', '')");
  assert.deepEqual(run.json('sortedMobileProjects().map((p) => p.id)'), ['p1'], '전체를 고르면 그 조건만 풀린다');
});

test('필터는 검색·완료 숨김과 함께 적용된다', () => {
  const run = harness();
  run("setMobileProjectFilter('client', '총회')");
  assert.deepEqual(run.json('sortedMobileProjects().map((p) => p.id)'), ['p1'], '방영완료 p4는 숨김');
  run('projectHideDone = false');
  assert.deepEqual(run.json('sortedMobileProjects().map((p) => p.id)'), ['p1', 'p4']);
  run("projectSearchQuery = 'D'");
  assert.deepEqual(run.json('sortedMobileProjects().map((p) => p.id)'), ['p4']);
});

test('필터 값은 PC와 같은 저장값에 기억되고, 초기화하면 모두 풀린다', () => {
  const run = harness();
  run("setMobileProjectFilter('type', '인터뷰'); setMobileProjectFilter('client', '지파')");
  assert.deepEqual(run.json('saved.projectFilters'), { type: '인터뷰', client: '지파', status: '' });
  assert.equal(run('renders'), 2, '고를 때마다 다시 그린다');
  run('resetMobileProjectFilters()');
  assert.deepEqual(run.json('saved.projectFilters'), { type: '', client: '', status: '' });
  assert.equal(run('sortedMobileProjects().length'), 3);
  run("setMobileProjectFilter('owner', 'x')");
  assert.equal(run('renders'), 3, '모르는 필터 이름은 무시');
});

test('필터 버튼은 적용 개수를 보여주고, 적용된 필터는 칩으로 보여 바로 풀 수 있다', () => {
  const run = harness();
  assert.doesNotMatch(run('mobileProjectFilterTrigger()'), /<small>/);
  assert.equal(run('mobileProjectActiveFiltersMarkup()'), '');
  run("setMobileProjectFilter('type', '홍보영상'); setMobileProjectFilter('status', '편집')");
  assert.match(run('mobileProjectFilterTrigger()'), /<small>2<\/small>/);
  assert.match(run('mobileProjectFilterTrigger()'), /aria-label="필터 2개 적용"/);
  const chips = run('mobileProjectActiveFiltersMarkup()');
  assert.match(chips, /data-mobile-project-filter-group="type" data-mobile-project-filter-value=""/);
  assert.match(chips, /data-mobile-project-filter-group="status" data-mobile-project-filter-value=""/);
  assert.doesNotMatch(chips, /group="client"/);
});

test('필터 창은 그룹별 전체·항목을 보여주고 결과 건수를 버튼에 표시한다', () => {
  const run = harness();
  assert.equal(run('renderMobileProjectFilterSheet(3)'), '', '닫혀 있으면 그리지 않는다');
  run("mobileProjectFilterOpen = true; setMobileProjectFilter('client', '지파')");
  const sheet = run('renderMobileProjectFilterSheet(2)');
  for (const label of ['분류', '발주부서', '진행상태']) assert.match(sheet, new RegExp(`<h4>${label}</h4>`));
  assert.match(sheet, /class="active" data-mobile-project-filter-group="client" data-mobile-project-filter-value="지파"/);
  assert.match(sheet, /class="active" data-mobile-project-filter-group="type" data-mobile-project-filter-value=""/, '안 고른 그룹은 전체가 선택');
  assert.match(sheet, /2건 보기/);
  assert.doesNotMatch(sheet, /data-mobile-project-filter-reset type="button" disabled/, '적용된 필터가 있으면 초기화 가능');
  run('resetMobileProjectFilters()');
  assert.match(run('renderMobileProjectFilterSheet(3)'), /data-mobile-project-filter-reset type="button" disabled/);
});

test('관리자 모드에서 지운 항목으로 걸린 필터도 창에 남아 풀 수 있고, 값은 이스케이프된다', () => {
  const run = harness();
  run(`mobileProjectFilterOpen = true; setMobileProjectFilter('type', '<b>지운분류</b>')`);
  const sheet = run('renderMobileProjectFilterSheet(0)');
  assert.match(sheet, /data-mobile-project-filter-value="&lt;b&gt;지운분류&lt;\/b&gt;"/);
  assert.doesNotMatch(sheet + run('mobileProjectActiveFiltersMarkup()'), /<b>지운분류/);
});

test('건수·빈 결과 문구가 필터를 반영한다', () => {
  const run = harness();
  run("setMobileProjectFilter('type', '인터뷰')");
  assert.equal(run("mobileListCountLabel('projects', 1)"), '필터 결과 1건');
  run("projectSearchQuery = 'B'");
  assert.equal(run("mobileListCountLabel('projects', 1)"), '‘B’ 검색·필터 결과 1건');
  run("projectSearchQuery = ''");
  assert.match(run("mobileListSearchEmpty('projects')"), /필터 조건에 맞는 영상이 없습니다/);
  assert.equal(run("mobileListCountLabel('works', 4)"), '총 4건', '업무 목록에는 영상 필터가 영향 없음');
});

test('PC 목록·모바일 화면·뒤로가기가 필터와 연결되어 있다', () => {
  assert.match(fn('renderProjectList'), /projectMatchesFilters\(project\)/);
  const mobile = fn('renderMobileProjectCards');
  assert.match(mobile, /mobileProjectFilterTrigger\(\)/);
  assert.match(mobile, /mobileProjectActiveFiltersMarkup\(\)/);
  assert.match(mobile, /renderMobileProjectFilterSheet\(projects\.length\)/);
  assert.match(source, /bind\("\[data-mobile-project-filter-group\]"/);
  assert.match(source, /if \(mobileProjectFilterOpen\) \{ mobileProjectFilterOpen = false; renderMobileDashboard\(\); return true; \}/);
});
