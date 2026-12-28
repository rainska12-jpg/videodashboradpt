import { connect, scheduled, mainRow } from '../lib/drive-backup.mjs';
import { verifyAdminAccess, restHeaders, supabaseConfig } from '../lib/telegram-digest.js';

const env = process.env;
async function database(query, options = {}) {
  const {url,key} = supabaseConfig({privileged:true});
  if (!url || !key) throw Error('config');
  const result = await fetch(url+'/rest/v1/dashboard_state?'+query,{
    ...options,signal:AbortSignal.timeout(10000),headers:{...restHeaders(key),...options.headers}
  });
  if (!result.ok) throw Error('database');
  return result;
}

async function capture() {
  const rows = [];
  let count;
  do {
    const response = await database('select=id,data,updated_at&order=id.asc&limit=500&offset='+rows.length,
      {headers:{Prefer:'count=exact'}});
    const total = Number(response.headers.get('content-range')?.split('/')[1]);
    const batch = await response.json();
    if (!Number.isInteger(total) || !batch.length || (count !== undefined && total !== count)) throw Error('database');
    count = total;
    rows.push(...batch);
  } while (rows.length < count);
  if (rows.length !== count) throw Error('database');
  const snapshot = {table:'dashboard_state',version:1,rows};
  mainRow(snapshot);
  return snapshot;
}

async function notify(reason) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.BACKUP_ADMIN_CHAT_ID) return;
  const r = await fetch('https://api.telegram.org/bot'+env.TELEGRAM_BOT_TOKEN+'/sendMessage',{
    method:'POST',signal:AbortSignal.timeout(5000),headers:{'Content-Type':'application/json'},
    body:JSON.stringify({chat_id:env.BACKUP_ADMIN_CHAT_ID,text:'PT대시보드 백업 실패 · '+reason})
  });
  if (!r.ok) throw Error('alert');
}

const messages = {
  config:'서버 백업 설정을 확인하세요.', auth:'Google Drive 재승인이 필요합니다.',
  folder:'백업 폴더의 공유 또는 삭제 상태를 확인하세요.', database:'서버 데이터 확인에 실패했습니다.',
  changed:'다른 변경사항이 있습니다. 새로고침 후 다시 확인하세요.',
  verify:'저장본과 원본이 일치하지 않습니다.', format:'백업 파일 형식을 확인하세요.',
  drive:'Google Drive 접근에 실패했습니다.'
};

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  if (env.VERCEL_ENV && env.VERCEL_ENV !== 'production') return res.status(403).end();
  const cron = req.method === 'GET';
  if (!cron && req.method !== 'POST') return res.status(405).end();
  const authorization = req.headers.authorization || '';
  if (cron && (!env.CRON_SECRET || authorization !== 'Bearer '+env.CRON_SECRET)) return res.status(401).end();
  let authorized = cron;
  try {
    if (!cron) {
      if (!authorization.startsWith('Bearer ') || !await verifyAdminAccess(authorization.slice(7),true))
        return res.status(403).json({error:'백업 담당 관리자 계정이 필요합니다.'});
      authorized = true;
    }
    const {action,id,version} = req.body || {};
    const store = await connect(env);
    if (cron) {
      await scheduled(store,capture);
      return res.json({ok:true});
    }
    const files = await store.list();
    if (action === 'list') return res.json({files,alerts:Boolean(env.BACKUP_ADMIN_CHAT_ID && env.TELEGRAM_BOT_TOKEN)});
    const now = new Date().toISOString();
    if (action === 'save') {
      if (files.length) await store.read(files[0].id);
      await store.save(await capture(),'manual',now);
      return res.json({ok:true});
    }
    if (!['preview','restore'].includes(action) || !files.some(f=>f.id===id))
      return res.status(400).json({error:'백업을 다시 선택하세요.'});
    const target = mainRow(await store.read(id));
    const current = await capture();
    const live = mainRow(current);
    if (action === 'preview') {
      const counts = row => ['projects','works','tasks','schedules'].map(k=>row.data[k].length);
      return res.json({version:live.updated_at,live:counts(live),target:counts(target),date:target.updated_at});
    }
    if (version !== live.updated_at || req.body.confirm !== 'RESTORE_MAIN') throw Error('changed');
    await store.save(current,'before-restore',now);
    const update = await database('id=eq.main&updated_at=eq.'+encodeURIComponent(version)+'&select=updated_at',{
      method:'PATCH',headers:{Prefer:'return=representation'},
      body:JSON.stringify({data:target.data,updated_at:new Date().toISOString()})
    });
    if ((await update.json()).length !== 1) throw Error('changed');
    return res.json({ok:true});
  } catch (error) {
    const message = messages[error.message] || '백업 처리 결과를 확인하세요.';
    if (authorized && (cron || req.body?.action === 'save')) {
      try { await notify(message); } catch { console.error('Backup notification failed'); }
    }
    console.error('Backup operation failed',message);
    return res.status(error.message==='changed'?409:500).json({error:message});
  }
}
