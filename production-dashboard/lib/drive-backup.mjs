import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';

const drive = 'https://www.googleapis.com/drive/v3/files';
const legacy = 'PT_dashboard_state_20261228_보안업데이트전.enc.json';
export function dayKST(date = new Date()) {
  return new Date(date.getTime() + 9 * 3600000).toISOString().slice(0, 10);
}

export function mainRow(snapshot) {
  if (snapshot.table !== 'dashboard_state' || snapshot.version !== 1 ||
      !Array.isArray(snapshot.rows) || new Set(snapshot.rows.map(r => r.id)).size !== snapshot.rows.length)
    throw Error('format');
  const row = snapshot.rows.find(r => r.id === 'main');
  if (!row?.updated_at || !['projects','works','tasks','schedules'].every(k => Array.isArray(row.data?.[k])))
    throw Error('format');
  return row;
}

export function seal(snapshot, key) {
  mainRow(snapshot);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const compressed = gzipSync(JSON.stringify(snapshot));
  const bytes = Buffer.concat([cipher.update(compressed), cipher.final()]);
  return Buffer.from(JSON.stringify({version:2, algorithm:'aes-256-gcm', keyId:'pt-dashboard-v1',
    iv:iv.toString('base64'), tag:cipher.getAuthTag().toString('base64'), data:bytes.toString('base64')}));
}

export function unseal(bytes, key) {
  const f = JSON.parse(bytes);
  if (![1,2].includes(f.version) || f.algorithm !== 'aes-256-gcm' || f.keyId !== 'pt-dashboard-v1') throw Error('format');
  const cipher = createDecipheriv('aes-256-gcm', key, Buffer.from(f.iv,'base64'));
  cipher.setAuthTag(Buffer.from(f.tag,'base64'));
  const raw = Buffer.concat([cipher.update(Buffer.from(f.data,'base64')), cipher.final()]);
  const snapshot = JSON.parse(f.version === 2 ? gunzipSync(raw,{maxOutputLength:64*1024*1024}) : raw);
  mainRow(snapshot);
  return snapshot;
}

export function expired(files) {
  const keep = {daily:30, monthly:12};
  return Object.keys(keep).flatMap(kind => files.filter(f => f.kind === kind)
    .sort((a,b) => b.createdTime.localeCompare(a.createdTime)).slice(keep[kind]));
}

export async function connect(env) {
  const folder = env.BACKUP_FOLDER_ID;
  const key = Buffer.from(env.BACKUP_KEY_BASE64 || '', 'base64');
  if (!/^[\w-]{10,}$/.test(folder || '') || key.length !== 32 || !env.BACKUP_REFRESH_TOKEN ||
      !env.BACKUP_CLIENT_ID || !env.BACKUP_CLIENT_SECRET) throw Error('config');
  const auth = await fetch('https://oauth2.googleapis.com/token', {
    method:'POST', signal:AbortSignal.timeout(8000),
    body:new URLSearchParams({client_id:env.BACKUP_CLIENT_ID, client_secret:env.BACKUP_CLIENT_SECRET,
      refresh_token:env.BACKUP_REFRESH_TOKEN, grant_type:'refresh_token'})
  });
  const token = await auth.json();
  if (!auth.ok || !token.access_token || token.scope !== 'https://www.googleapis.com/auth/drive.file') throw Error('auth');
  async function request(url, options = {}) {
    const response = await fetch(url, {...options, signal:AbortSignal.timeout(12000),
      headers:{...options.headers, Authorization:'Bearer '+token.access_token}});
    if (!response.ok) throw Error('drive');
    return response;
  }
  const info = await (await request(drive+'/'+folder+'?fields=trashed,shared,mimeType')).json();
  if (info.trashed || info.shared !== false || info.mimeType !== 'application/vnd.google-apps.folder') throw Error('folder');

  async function list() {
    const files = [];
    const query = new URLSearchParams({q:"'"+folder+"' in parents and trashed=false",
      fields:'nextPageToken,files(id,name,size,createdTime,shared,appProperties)',pageSize:'100'});
    do {
      const page = await (await request(drive+'?'+query)).json();
      for (const file of page.files) {
        const meta = file.appProperties;
        const original = file.name === legacy;
        if (!original && meta?.source !== 'pt-dashboard-v2') continue;
        if (file.shared !== false) throw Error('folder');
        files.push({id:file.id, size:Number(file.size), createdTime:file.createdTime,
          kind:original?'original':meta.kind, period:meta?.period});
      }
      if (!page.nextPageToken) break;
      query.set('pageToken',page.nextPageToken);
    } while (true);
    return files.sort((a,b)=>b.createdTime.localeCompare(a.createdTime));
  }
  async function read(id) {
    if (!/^[\w-]+$/.test(id)) throw Error('file');
    const bytes = await (await request(drive+'/'+id+'?alt=media')).arrayBuffer();
    return unseal(Buffer.from(bytes),key);
  }
  async function save(snapshot,kind,period) {
    const encrypted = seal(snapshot,key);
    const boundary = randomBytes(20).toString('hex');
    const metadata = {name:'PT_'+kind+'_'+period+'.enc.json',parents:[folder],
      appProperties:{source:'pt-dashboard-v2',kind,period}};
    const body = Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Type: application/json\r\n\r\n'+
      JSON.stringify(metadata)+'\r\n--'+boundary+'\r\nContent-Type: application/json\r\n\r\n'),
      encrypted,Buffer.from('\r\n--'+boundary+'--\r\n')]);
    const response = await request('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,shared',
      {method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body});
    const file = await response.json();
    if (file.shared !== false || JSON.stringify(await read(file.id)) !== JSON.stringify(snapshot)) throw Error('verify');
    return file.id;
  }
  async function trash(id) {
    await request(drive+'/'+id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:'{"trashed":true}'});
  }
  return {list,read,save,trash};
}

export async function scheduled(store, capture, day = dayKST()) {
  const files = await store.list();
  const reference = files.find(f => f.kind === 'original') || files[0];
  if (reference) await store.read(reference.id);
  let snapshot;
  for (const [kind,period] of [['daily',day],['monthly',day.slice(0,7)]]) {
    const existing = files.find(f=>f.kind===kind && f.period===period);
    if (existing) {
      try { await store.read(existing.id); continue; }
      catch (error) { if (error.message === 'drive') throw error; }
    }
    snapshot ??= await capture();
    await store.save(snapshot,kind,period);
  }
  for (const file of expired(await store.list())) await store.trash(file.id);
}
