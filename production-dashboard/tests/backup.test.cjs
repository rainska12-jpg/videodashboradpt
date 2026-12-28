const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const lib=import('../lib/drive-backup.mjs');
const key=crypto.randomBytes(32);
const snapshot={version:1,table:'dashboard_state',rows:[{id:'main',updated_at:'2026-12-28T03:00:00Z',
  data:{projects:['인터뷰'],works:[],tasks:[],schedules:[],memo:'영상'.repeat(1000)}}]};

test('압축 및 암호화 후 원본 대조, 잘못된 키와 변조 차단',async()=>{
  const {seal,unseal}=await lib;
  const bytes=seal(snapshot,key);
  assert.ok(bytes.length<1000);
  assert.deepEqual(unseal(bytes,key),snapshot);
  assert.throws(()=>unseal(bytes,crypto.randomBytes(32)));
  const broken=JSON.parse(bytes);
  broken.tag=Buffer.alloc(16).toString('base64');
  assert.throws(()=>unseal(JSON.stringify(broken),key));
});
test('한국시간 3시 월간 첫 백업, 재호출 및 다음날 처리',async()=>{
  const {scheduled,dayKST}=await lib;
  const files=[];
  const store={list:async()=>files,read:async()=>snapshot,save:async(s,kind,period)=>files.push({kind,period,createdTime:period})};
  const day=dayKST(new Date('2026-12-31T18:00:00Z'));
  assert.equal(day,'2027-01-01');
  for(const d of [day,day,'2027-01-02']) await scheduled(store,async()=>snapshot,d);
  assert.deepEqual(files.map(f=>f.kind),['daily','monthly','daily']);
});
test('일별 30개, 월별 12개, 수동·원본·복구 직전 보존',async()=>{
  const {expired}=await lib;
  const files=['daily','monthly','manual','original','before-restore'].flatMap(kind=>
    Array.from({length:32},(_,i)=>({kind,createdTime:String(i).padStart(2,'0')})));
  const old=expired(files);
  assert.equal(old.length,22);
  assert.deepEqual(old.filter(f=>f.kind==='daily').map(f=>f.createdTime),['01','00']);
});
test('백업 검증 실패 시 휴지통 이동 중단',async()=>{
  const {scheduled}=await lib;
  let deleted=false;
  await assert.rejects(scheduled({list:async()=>[],save:async()=>{throw Error('verify')},trash:()=>{deleted=true}},async()=>snapshot));
  assert.equal(deleted,false);
});
test('예약 인증 차단, 관리자 복구 전 백업 및 동시 수정 보호',async t=>{
  const {seal}=await lib;
  const old=process.env;
  process.env={...old,BACKUP_FOLDER_ID:'folder-test-001',BACKUP_KEY_BASE64:key.toString('base64'),
    BACKUP_CLIENT_ID:'client',BACKUP_CLIENT_SECRET:'secret',BACKUP_REFRESH_TOKEN:'token',BACKUP_ADMIN_USER_ID:'owner',
    SUPABASE_SECRET_KEY:'sb_secret_test',SUPABASE_ANON_KEY:'anon',SUPABASE_URL:'https://test.invalid',CRON_SECRET:'cron'};
  t.after(()=>{process.env=old});
  const {default:handler}=await import('../api/backup.js');
  let uploaded, patches=0, user='other', concurrent=true;
  const live=snapshot.rows[0];
  t.mock.method(global,'fetch',async(url,options={})=>{
    url=String(url);
    if(url.includes('/auth/v1/user')) return Response.json({id:user});
    if(url.includes('/profiles?')) return Response.json([{role:'admin',approved:true,status:'approved'}]);
    if(url.includes('oauth2.googleapis.com')) return Response.json({access_token:'token',scope:'https://www.googleapis.com/auth/drive.file'});
    if(url.includes('/files/folder-test-001')) return Response.json({shared:false,mimeType:'application/vnd.google-apps.folder'});
    if(url.includes('/upload/')) {
      uploaded=options.body.toString().split('\r\n\r\n')[2].split('\r\n')[0];
      return Response.json({id:'copy',shared:false});
    }
    if(url.includes('/files/copy')) return new Response(uploaded);
    if(url.includes('/files/test')) return new Response(seal(snapshot,key));
    if(url.includes('/files?')) return Response.json({files:[{id:'test',shared:false,appProperties:{source:'pt-dashboard-v2',kind:'daily'}}]});
    if(options.method==='PATCH'){
      assert.ok(uploaded);
      assert.ok(url.includes('id=eq.main&updated_at=eq.'));
      patches++;
      assert.deepEqual(JSON.parse(options.body).data,live.data);
      return Response.json(concurrent?[]:[{updated_at:'restored'}]);
    }
    return Response.json([live],{headers:{'content-range':'0-0/1'}});
  });
  const res={setHeader(){},status(n){this.code=n;return this},end(){},json(d){this.value=d}};
  await handler({method:'GET',headers:{}},res);
  assert.equal(res.code,401);
  const req={method:'POST',headers:{authorization:'Bearer token'},body:{action:'restore',id:'test',confirm:'RESTORE_MAIN'}};
  await handler(req,res);
  assert.equal(res.code,403);
  user='owner';
  await handler(req,res);
  assert.equal(res.code,409);
  assert.equal(patches,0);
  req.body.version=live.updated_at;
  await handler(req,res);
  assert.equal(patches,1);
  assert.equal(res.code,409);
  concurrent=false;
  await handler(req,res);
  assert.equal(patches,2);
  assert.equal(res.value.ok,true);
});
