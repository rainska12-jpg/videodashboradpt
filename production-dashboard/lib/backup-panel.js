(() => {
  const types = {daily:'일별',monthly:'월별',original:'최초',manual:'수동','before-restore':'복구 직전'};
  const date = value => new Date(value).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
  const size = bytes => (bytes/1048576).toFixed(2)+' MB';
  const panels = new Map();
  const button = (label, click) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = label;
    el.onclick = click;
    return el;
  };
  window.mountBackupPanel = (container, client, ready) => {
    const previous = panels.get(container.id);
    if (previous?.processing) {
      container.replaceWith(previous.element);
      return;
    }
    const panel = {element:container, processing:false};
    panels.set(container.id,panel);
    let notice = '';
    const api = async (action, extra = {}) => {
      const session = (await client?.auth.getSession())?.data?.session;
      if (!session) throw Error('운영 관리자 계정으로 로그인하세요.');
      const response = await fetch('/api/backup',{
        method:'POST', headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},
        body:JSON.stringify({action,...extra})
      });
      const data = await response.json().catch(()=>null);
      if (!response.ok || !data) throw Error(data?.error || '서버 연결과 배포 상태를 확인하세요.');
      return data;
    };
    const execute = async (action,id) => {
      if (panel.processing) return;
      panel.processing = true;
      notice = '';
      container.textContent = '백업 파일을 확인하고 있습니다…';
      try {
        if (action !== 'list' && !ready()) throw Error('업무 저장 완료 후 다시 시도하세요.');
        if (action === 'save') {
          await api('save');
          notice = '수동 백업 및 원본 대조 완료';
        }
        if (action === 'preview') {
          const preview = await api('preview',{id});
          const counts = ['영상','업무','할 일','일정'].map((k,i)=>k+' '+preview.live[i]+' → '+preview.target[i]).join('\n');
          if (container.isConnected && window.confirm(date(preview.date)+' 시점으로 팀 업무 전체를 복구할까요?\n'+counts+
              '\n게시판과 설정도 함께 돌아갑니다. 현재 상태를 먼저 백업합니다. 텔레그램 전송 이력은 유지됩니다.')) {
            if (!ready()) throw Error('변경사항을 저장한 뒤 다시 시도하세요.');
            await api('restore',{id,version:preview.version,confirm:'RESTORE_MAIN'});
            location.reload();
            return;
          }
        }
        const {files,alerts} = await api('list');
        const summary = document.createElement('p');
        const last = files.find(f=>f.kind==='daily');
        summary.textContent = '최근 일별 백업 '+(last?date(last.createdTime):'기록 없음')+' · '+files.length+'개 · '+
          size(files.reduce((n,f)=>n+f.size,0))+' · 실패 알림 '+(alerts?'설정됨':'미설정');
        const save = button('지금 백업하기',()=>execute('save'));
        save.className = 'primary';
        container.replaceChildren(summary,save,button('새로고침',()=>execute('list')));
        if (notice) container.append(document.createTextNode(' '+notice));
        for (const file of files) {
          const row = document.createElement('div');
          row.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid #ddd;flex-wrap:wrap';
          row.append((types[file.kind]||'기타')+' · '+date(file.createdTime)+' · '+size(file.size),
            button('복구 전 비교',()=>execute('preview',file.id)));
          container.append(row);
        }
      } catch (error) {
        container.replaceChildren(error.message+' ',button('목록 다시 확인',()=>execute('list')));
      } finally {
        panel.processing = false;
      }
    };
    execute('list');
  };
})();
