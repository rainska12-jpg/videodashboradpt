const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');
const tokenCss = fs.readFileSync(path.join(root, 'design-tokens.css'), 'utf8');
const tokens = new Map([...tokenCss.matchAll(/(--(?:color|radius|text)-[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const cssFiles = fs.readdirSync(root).filter((f) => f.endsWith('.css') && f !== 'design-tokens.css');
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const sources = Object.fromEntries(cssFiles.map((f) => [f, stripComments(fs.readFileSync(path.join(root, f), 'utf8'))]));
const hex6 = (h) => (h.length === 3 ? [...h].map((c) => c + c).join('') : h).toLowerCase();
const declarations = (css) => [...css.matchAll(/([-\w]+)\s*:\s*([^;{}]+?)\s*(?=[;}])/g)].map((m) => ({ prop: m[1].toLowerCase(), value: m[2] }));

test('공통 값 파일은 다른 CSS보다 먼저 불러오고, 오프라인 캐시에도 들어 있다', () => {
  const links = [...html.matchAll(/<link rel="stylesheet" href="\.\/([\w-]+\.css)(?:\?v=\d+)?"/g)].map((m) => m[1]);
  assert.equal(links[0], 'design-tokens.css');
  assert.deepEqual([...links].sort(), [...cssFiles, 'design-tokens.css'].sort(), '모든 CSS 파일이 화면에 연결돼 있어야 합니다');
  assert.match(sw, /"\/design-tokens\.css\?v=\d+"/);
});

test('색·둥글기·글자 크기 공통 값이 정해져 있고, 다른 파일에서 다시 정의하지 않는다', () => {
  assert.ok(tokens.size >= 40, `토큰 ${tokens.size}개`);
  for (const [name, value] of tokens) {
    if (name.startsWith('--color-')) assert.match(value, /^#[0-9a-f]{6}$/, name);
    else assert.match(value, /^\d+px$/, name);
  }
  for (const [file, css] of Object.entries(sources)) {
    assert.doesNotMatch(css, /--(?:color|radius|text)-[\w-]+\s*:/, `${file}에서 공통 값을 다시 정의하면 안 됩니다`);
  }
});

test('CSS에서 쓰는 공통 값 이름은 모두 정의돼 있다(오타면 값이 사라짐)', () => {
  let uses = 0;
  for (const [file, css] of Object.entries(sources)) {
    for (const m of css.matchAll(/var\((--(?:color|radius|text)-[\w-]+)\)/g)) {
      uses += 1;
      assert.ok(tokens.has(m[1]), `${file}: ${m[1]}`);
    }
  }
  assert.ok(uses > 2000, `사용 ${uses}곳`);
});

test('공통 값으로 묶은 색·둥글기·글자 크기는 날값으로 다시 쓰지 않는다', () => {
  const colors = new Map([...tokens].filter(([n]) => n.startsWith('--color-')).map(([n, v]) => [v.slice(1), n]));
  const radius = new Map([...tokens].filter(([n]) => n.startsWith('--radius-')).map(([n, v]) => [v, n]));
  const text = new Map([...tokens].filter(([n]) => n.startsWith('--text-')).map(([n, v]) => [v, n]));
  const problems = [];
  for (const [file, css] of Object.entries(sources)) {
    for (const { prop, value } of declarations(css)) {
      const plain = value.replace(/\s*!important$/, '');
      if (prop === 'font-size' && text.has(plain)) problems.push(`${file}: font-size: ${plain} → var(${text.get(plain)})`);
      if (/^border(-(top|bottom)-(left|right))?-radius$/.test(prop) && radius.has(plain)) problems.push(`${file}: ${prop}: ${plain} → var(${radius.get(plain)})`);
      if (/url\(/i.test(value)) continue;
      for (const m of value.matchAll(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g)) {
        const name = colors.get(hex6(m[1]));
        if (name) problems.push(`${file}: ${prop}: ${m[0]} → var(${name})`);
      }
    }
  }
  assert.deepEqual(problems.slice(0, 10), [], `${problems.length}곳`);
});

test('1px 차이로 흩어져 있던 둥글기·글자 크기는 가까운 공통 값으로 합쳐져 다시 쓰지 않는다', () => {
  const oldRadius = new Set(['5px', '7px', '9px', '11px', '13px', '15px', '17px', '19px', '99px', '100px', '500px', '9999px']);
  const oldText = new Set(['7px', '19px', '21px', '23px', '25px', '27px']);
  const problems = [];
  for (const [file, css] of Object.entries(sources)) {
    for (const { prop, value } of declarations(css)) {
      const parts = value.replace(/\s*!important$/, '').split(/[\s/]+/);
      if (/^border(-(top|bottom)-(left|right))?-radius$/.test(prop)) parts.filter((p) => oldRadius.has(p)).forEach((p) => problems.push(`${file}: ${prop}: ${p}`));
      if (prop === 'font-size' && oldText.has(parts.join(' '))) problems.push(`${file}: font-size: ${parts[0]}`);
    }
  }
  assert.deepEqual(problems, []);
  assert.equal(tokens.get('--radius-pill'), '999px');
  assert.equal(tokens.get('--text-base'), '15px', '모바일 본문 15px은 일부러 쓰는 크기라 이름을 붙여 남김');
  assert.equal(tokens.get('--text-title'), '17px');
});

test('작은 글자를 2px 키운 뒤 가장 작은 글자는 10px, 많이 쓰는 12px 자리는 14px이다', () => {
  const textSizes = [...tokens].filter(([n]) => n.startsWith('--text-')).map(([, v]) => parseInt(v, 10));
  assert.equal(Math.min(...textSizes), 10);
  assert.equal(tokens.get('--text-sm'), '14px');
  assert.equal(tokens.get('--text-xs'), '13px');
  for (const [file, css] of Object.entries(sources)) {
    for (const m of css.matchAll(/font:\s*\d+\s+(\d+)px/g)) assert.ok(Number(m[1]) > 14, `${file}: font 묶음 표기의 작은 글자는 공통 값으로 (${m[0]})`);
  }
});
