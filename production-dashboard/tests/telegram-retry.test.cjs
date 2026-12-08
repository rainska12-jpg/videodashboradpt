const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const libPath = path.join(__dirname, '../lib/telegram-digest.js');
const telegram = import(`data:text/javascript;base64,${Buffer.from(fs.readFileSync(libPath, 'utf8')).toString('base64')}`);
const appSource = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');

Object.assign(process.env, {
  SUPABASE_URL: 'https://db.test', SUPABASE_SECRET_KEY: 'sb_secret_test', SUPABASE_ANON_KEY: 'anon',
  CRON_SECRET: 'cron', TELEGRAM_BOT_TOKEN: 'bot', TELEGRAM_CHAT_ID: 'chat'
});

function seoulToday() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' })
    .formatToParts(new Date()).map((p) => [p.type, p.value]));
  const key = `${parts.year}-${parts.month}-${parts.day}`;
  const next = new Date(`${key}T00:00:00Z`); next.setUTCDate(next.getUTCDate() + 1);
  return { key, weekday: new Date(`${key}T00:00:00Z`).getUTCDay(), tomorrow: next.toISOString().slice(0, 10) };
}

// 가짜 Supabase(REST) + 가짜 텔레그램. telegramReplies에 차례로 응답을 넣는다(없으면 성공).
function fakeServer({ state, telegramReplies = [] }) {
  const rows = new Map([['main', { data: state, updated_at: 't0' }]]);
  let clock = 0;
  const sent = [];
  const replies = [...telegramReplies];
  global.fetch = async (url, init = {}) => {
    const u = new URL(url);
    const json = (status, body) => ({ ok: status < 400, status, json: async () => body });
    if (u.hostname === 'api.telegram.org') {
      const reply = replies.shift() || { status: 200, body: { ok: true, result: { message_id: sent.length + 1 } } };
      if (reply.throw) throw new TypeError('fetch failed');
      if (reply.status === 200) sent.push(JSON.parse(init.body).text);
      return json(reply.status, reply.body);
    }
    const id = (u.searchParams.get('id') || '').replace(/^eq\./, '');
    const method = init.method || 'GET';
    if (method === 'GET') return json(200, rows.has(id) ? [rows.get(id)] : []);
    if (method === 'PATCH') {
      const row = rows.get(id);
      if (!row || `eq.${row.updated_at}` !== u.searchParams.get('updated_at')) return json(200, []);
      const body = JSON.parse(init.body);
      rows.set(id, { data: body.data, updated_at: `t${++clock}` });
      return json(200, [rows.get(id)]);
    }
    const body = JSON.parse(init.body);
    if (u.searchParams.get('on_conflict') === 'id') { rows.set(body.id, { data: body.data, updated_at: `t${++clock}` }); return json(201, null); }
    if (rows.has(body.id)) return json(409, { message: 'duplicate' });
    rows.set(body.id, { data: body.data, updated_at: `t${++clock}` });
    return json(201, null);
  };
  return { rows, sent, replies };
}

async function runAt(hour, waits = []) {
  const { handleScheduledTelegramDigest } = await telegram;
  const res = { code: 0, body: null, setHeader() {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await handleScheduledTelegramDigest({ method: 'GET', headers: { authorization: 'Bearer cron' } }, res, hour, { wait: async (ms) => { waits.push(ms); } });
  return res;
}

const digestState = () => ({ telegramDigest: { deliveryMode: 'daily', deliveryTime: '09:00' }, tasks: [], projects: [], works: [] });
const down = { status: 502, body: { ok: false, description: 'Bad Gateway' } };

test('일시적 오류(5xx·연결 실패·429)면 한 번 실행 안에서 몇 초 뒤 다시 보낸다', async () => {
  const server = fakeServer({ state: digestState(), telegramReplies: [down, { throw: true }] });
  const waits = [];
  const res = await runAt(9, waits);
  assert.equal(res.code, 200);
  assert.equal(server.sent.length, 1);
  assert.deepEqual(waits, [1000, 3000]);
  const lock = server.rows.get(`telegram-digest-run-${seoulToday().key}`).data;
  assert.equal(lock.status, 'sent');
  assert.equal(lock.retried, false);

  const { sendTelegramWithRetry } = await telegram;
  fakeServer({ state: {}, telegramReplies: [{ status: 429, body: { ok: false, description: 'Too Many Requests', parameters: { retry_after: 4 } } }] });
  const waits2 = [];
  await sendTelegramWithRetry('x', { wait: async (ms) => waits2.push(ms) });
  assert.deepEqual(waits2, [4000], '텔레그램이 알려준 대기 시간을 따른다');
});

test('설정 오류(400)는 그 자리에서 다시 보내지 않는다', async () => {
  const server = fakeServer({ state: digestState(), telegramReplies: [{ status: 400, body: { ok: false, description: 'Bad Request: chat not found' } }] });
  const waits = [];
  const res = await runAt(9, waits);
  assert.equal(res.code, 500);
  assert.deepEqual(waits, []);
  assert.equal(server.sent.length, 0);
  const lock = server.rows.get(`telegram-digest-run-${seoulToday().key}`).data;
  assert.equal(lock.status, 'failed');
  assert.equal(lock.willRetry, true);
  assert.equal(lock.nextRetryHour, 10);
  assert.equal(server.rows.get('telegram-digest-status').data.nextRetryHour, 10, '대시보드에 다음 시도 시각이 보인다');
});

test('예약 시각에 실패하면 다음 매시 실행에서 다시 보내고, 보낸 뒤에는 더 보내지 않는다', async () => {
  const server = fakeServer({ state: digestState(), telegramReplies: [down, down, down] });
  await runAt(9);
  assert.equal(server.sent.length, 0);
  const res = await runAt(10);
  assert.equal(res.code, 200);
  assert.equal(server.sent.length, 1);
  assert.match(server.sent[0], /09:00 예약 전송이 실패해 다시 보냅니다/);
  const lock = server.rows.get(`telegram-digest-run-${seoulToday().key}`).data;
  assert.equal(lock.status, 'sent');
  assert.equal(lock.attempt, 2);
  assert.equal(lock.retried, true);
  await runAt(11);
  await runAt(10);
  assert.equal(server.sent.length, 1, '이미 보냈으면 다시 안 보낸다');
});

test('다시 보내기는 예약 뒤 2시간까지만, 같은 시각에 두 번 돌아도 한 번만 시도한다', async () => {
  const server = fakeServer({ state: digestState(), telegramReplies: Array(9).fill(down) });
  await runAt(9);
  await runAt(10);
  await runAt(10);
  const lockId = `telegram-digest-run-${seoulToday().key}`;
  assert.equal(server.rows.get(lockId).data.attempt, 2, '10시 중복 실행은 건너뜀');
  await runAt(11);
  const lock = server.rows.get(lockId).data;
  assert.equal(lock.attempt, 3);
  assert.equal(lock.willRetry, false);
  assert.equal(lock.nextRetryHour, null);
  server.replies.length = 0;
  await runAt(12);
  assert.equal(server.sent.length, 0, '12시에는 더 시도하지 않는다');
  assert.equal(server.rows.get(lockId).data.attempt, 3);
});

test('예약 시각에 아예 실행되지 않은 날(기록 없음)은 늦게 보내지 않는다', async () => {
  const server = fakeServer({ state: digestState() });
  const res = await runAt(10);
  assert.equal(res.code, 200);
  assert.equal(server.sent.length, 0);
  assert.equal(server.rows.has(`telegram-digest-run-${seoulToday().key}`), false);
});

test('보내기에 성공한 뒤 상태 저장이 한 번 실패해도 실패로 남지 않아 중복 전송이 없다', async () => {
  const server = fakeServer({ state: digestState() });
  const real = global.fetch;
  let failOnce = true;
  global.fetch = async (url, init = {}) => {
    if (failOnce && String(url).includes('on_conflict=id')) { failOnce = false; return { ok: false, status: 503, json: async () => ({}) }; }
    return real(url, init);
  };
  await runAt(9);
  assert.equal(server.sent.length, 1);
  assert.equal(server.rows.get(`telegram-digest-run-${seoulToday().key}`).data.status, 'sent');
  await runAt(10);
  assert.equal(server.sent.length, 1);
});

test('방송실 예약 공지도 실패하면 다음 시각에 다시 보낸다', async () => {
  const today = seoulToday();
  const state = {
    studioTelegram: { rules: [{ id: 'r1', name: '전날 공지', mode: 'previous-day', weekday: today.weekday, deliveryTime: '18:00' }] },
    staffEvents: [{ id: 'e1', title: '교육 생중계', date: today.tomorrow, startTime: '10:00', staffRows: [] }]
  };
  const server = fakeServer({ state, telegramReplies: [down, down, down] });
  await runAt(18);
  assert.equal(server.rows.get(`telegram-studio-run-r1-${today.key}`).data.nextRetryHour, 19);
  await runAt(19);
  assert.equal(server.sent.length, 1);
  assert.match(server.sent[0], /18:00 예약 전송이 실패해 다시 보냅니다/);
  assert.match(server.sent[0], /교육 생중계/);
  assert.equal(server.rows.get('telegram-studio-status').data.retried, true);
});

test('23시 예약은 다음 날로 넘겨 다시 보내지 않는다', async () => {
  const { scheduledRunKind } = await telegram;
  assert.equal(scheduledRunKind(9, 9), 'due');
  assert.equal(scheduledRunKind(10, 9), 'retry');
  assert.equal(scheduledRunKind(11, 9), 'retry');
  assert.equal(scheduledRunKind(12, 9), null);
  assert.equal(scheduledRunKind(8, 9), null);
  const server = fakeServer({ state: { telegramDigest: { deliveryMode: 'daily', deliveryTime: '23:00' } }, telegramReplies: [down, down, down] });
  await runAt(23);
  assert.equal(server.rows.get(`telegram-digest-run-${seoulToday().key}`).data.willRetry, false);
});

test('대시보드 전송 상태에 다음 시도 시각이 나온다', () => {
  const start = appSource.indexOf('function telegramRetryNote(');
  const note = new Function(`${appSource.slice(start, appSource.indexOf('\nfunction ', start + 1))}; return telegramRetryNote;`)();
  assert.equal(note({ status: 'failed', willRetry: true, nextRetryHour: 10 }), ' · 10:00에 다시 보냅니다');
  assert.match(note({ status: 'failed', willRetry: false }), /직접 보내 주세요/);
  assert.equal(note({ status: 'failed' }), '', '예전 기록은 그대로');
  assert.equal(note({ status: 'sent' }), '');
});

test('텔레그램이 알려준 실패 이유가 대시보드 상태에 그대로 남는다', async () => {
  const server = fakeServer({ state: digestState(), telegramReplies: [{ status: 400, body: { ok: false, description: 'Bad Request: chat not found' } }] });
  await runAt(9);
  assert.equal(server.rows.get('telegram-digest-status').data.error, '텔레그램 전송 실패: Bad Request: chat not found');
});
