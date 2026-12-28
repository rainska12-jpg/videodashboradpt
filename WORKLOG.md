# 공동 개발 작업 일지 (WORKLOG)

> **GPT(Codex)**와 **Gemini(Antigravity)**가 번갈아가며 개발하기 위해 **사용자의 지시로 운영하는 인수인계 문서**입니다.
> 모든 AI는 개발 시작 전 이 문서를 먼저 읽고, 작업이 끝나면 **최신 기록을 맨 위에 추가**합니다. (세부 규칙: [`AGENTS.md`](./AGENTS.md))

---

## 현재 상태 요약

- **최신 반영 커밋**: 운영 코드 `2293591`, 교대 규칙 `245a36d`. 이후 변경은 이 작업 일지에 기록.
- **운영 URL**: https://ptmh.app/
- **최근 검증**: 백업·저장 테스트 17개 통과. Google 운영 인증, 필수 설정 6개, Vercel 재배포 완료. 홈 200, 미인증 백업 GET 401 / POST 403. 12월 29일 08:05 수동 백업 및 원본 대조 성공.
- **남은 작업**: 다음 예약 백업 결과 확인, 개인 텔레그램 실패 알림 설정, Supabase 세부 권한 보완.

---

## 기록 작성 템플릿 (새 작업 시 복사해 맨 위에 추가)

```markdown
### YYYY-MM-DD HH:MM (KST) — [GPT (Codex) 또는 Gemini (Antigravity)]
- **커밋**: `해시` (또는 로컬 작업 중)
- **완료한 작업**:
  - ...
- **변경 파일**:
  - `...`
- **테스트 및 배포 검증**:
  - ...
- **다음 작업자에게 남기는 메모**:
  - ...
```

---

## 작업 이력 (최신순)

### 2026-12-29 08:05 (KST) — GPT (Codex)
- **커밋**: 운영 코드 `2293591`, 작업 전 HEAD `245a36d`. 이번 변경은 인수인계 문서만 해당.
- **완료한 작업**: 운영 사이트 관리자 → 백업 및 복구에서 ‘지금 백업하기’ 1회 실행. Google Drive 저장 후 재다운로드·복호화와 원본 대조 성공.
- **변경 파일**: WORKLOG.md
- **테스트 및 배포 검증**: ptmh.app에 ‘수동 백업 및 원본 대조 완료’ 표시. 08:05:11 수동 0.24 MB, 최초 3.03 MB, 총 2개 3.27 MB. 운영 데이터 복구는 실행하지 않음.
- **다음 작업자에게 남기는 메모**: 12월 30일 03시대(KST) 예약 실행 후 일별·월별 파일 확인. 개인 알림용 BACKUP_ADMIN_CHAT_ID 미설정. Supabase 권한 점검 후 월말보고서 새 양식과 제출본 요청.

### 2026-12-29 08:01 (KST) — GPT (Codex)
- **커밋**: 코드 변경 없음. HEAD `245a36d`, 운영 코드 `2293591`.
- **완료한 작업**: 프로덕션 Google 계정의 drive.file 단독 권한 확인, 임시 리디렉션 삭제, Vercel 운영 전용 Secret BACKUP_REFRESH_TOKEN 등록 후 재배포.
- **변경 파일**: WORKLOG.md. 비밀값은 기록하지 않음.
- **테스트 및 배포 검증**: Vercel 4Bvm2Xn83rZxBBfKQir3jYAi6mMw Ready, ptmh.app 연결 확인. 홈 200, 미인증 백업 GET 401 / POST 403.
- **다음 작업자에게 남기는 메모**: 관리자 화면에서 수동 백업 확인 후 결과 기록.

### 2026-12-29 07:54 (KST) — GPT (Codex)
- **커밋**: 로컬 기록 갱신 중, HEAD `245a36d`, 운영 코드 `2293591`.
- **완료한 작업**: Gemini 인계 사항과 Git 대조. Vercel CLI에서 ptdash/videodashboradpt Production 전용 BACKUP_ADMIN_USER_ID, BACKUP_KEY_BASE64, BACKUP_CLIENT_SECRET, BACKUP_CLIENT_ID, BACKUP_FOLDER_ID 등록 확인.
- **변경 파일**: WORKLOG.md. 저장소 밖 인증 도구에서 테스트용 토큰과 운영용 토큰 분리.
- **테스트 및 배포 검증**: 백업·저장 테스트 17개 통과. 이번 단계 신규 배포 없음.
- **다음 작업자에게 남기는 메모**: Google drive.file 단독 재승인 후 BACKUP_REFRESH_TOKEN 등록, 임시 로컬 리디렉션 제거, 재배포 및 수동 백업 검증. BACKUP_ADMIN_CHAT_ID는 별도 미설정.

### 2026-12-29 00:02 (KST) — Gemini (Antigravity)
- **커밋**: 로컬 기록만 갱신 (코드 변경 없음, `HEAD`는 `245a36d`)
- **완료한 작업**:
  - 백업 설정 마무리를 위해 `WORKLOG.md`, `production-dashboard/api/backup.js`, `production-dashboard/lib/drive-backup.js`, `production-dashboard/.env.local.example`을 점검함.
  - `chrome-devtools` MCP(`list_pages`) 실행 시 `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` 미존재 오류 확인. `/Applications` 및 Spotlight(`mdfind`) 조회 결과 이 Mac에는 Google Chrome이 설치되어 있지 않음(`Safari.app`, `Whale.app`만 존재).
  - 로컬 터미널에 `vercel` CLI가 없고 Antigravity `vercel-plugin`도 미로그인 상태임을 확인함.
  - 사용자가 일단 GPT 쪽에서 이어서 진행하기로 결정해 현재까지의 상태와 환경 진단 결과를 `WORKLOG.md`에 기록하고 대기 상태로 전환함.
- **변경 파일**:
  - `WORKLOG.md`
- **테스트 및 배포 검증**:
  - 코드 변경 없음 (기존 `2293591` 배포 상태 유지).
- **다음 작업자에게 남기는 메모**:
  - `production-dashboard/lib/drive-backup.js` 58행에서 `token.scope !== 'https://www.googleapis.com/auth/drive.file'`을 엄격 비교하므로, 새 `BACKUP_REFRESH_TOKEN` 발급 시 반드시 `drive.file` 단일 스코프만 승인해야 합니다.
  - 이 Mac에는 Google Chrome이 없으므로 브라우저 작업이 필요하면 `Whale` 또는 `Safari` 기준으로 진행하거나, Vercel CLI/대시보드로 `BACKUP_*` 환경변수 확인·등록 → Production Redeploy → `https://ptmh.app/` 수동 백업 검증 순서로 마무리해 주세요.

### 2026-12-28 22:28 (KST) — Gemini (Antigravity)
- **커밋**: `2293591` (배포 완료) + 이번 문서(`AGENTS.md`, `WORKLOG.md`) 추가
- **완료한 작업**:
  - GPT(Codex)가 사용량 한도로 중단한 운영 서버 배포 및 검증 작업을 이어받아 마무리함.
  - Vercel 운영 서버(`/api/backup`)에서 `.mjs` import로 발생하던 `500 FUNCTION_INVOCATION_FAILED` 오류를 수정하기 위해 `lib/drive-backup.mjs`를 `lib/drive-backup.js`로 변경하고 참조 경로를 통일함.
  - 사용자의 지시에 따라 GPT ↔ Gemini 교대 개발을 위한 공통 규칙 문서(`AGENTS.md`)와 작업 일지(`WORKLOG.md`)를 저장소 루트에 생성함.
- **변경 파일**:
  - `production-dashboard/lib/drive-backup.mjs` → `production-dashboard/lib/drive-backup.js`
  - `production-dashboard/api/backup.js`
  - `production-dashboard/tests/backup.test.cjs`
  - `AGENTS.md`, `WORKLOG.md`
- **테스트 및 배포 검증**:
  - 단위 테스트 `backup.test.cjs`, `dashboard-save.test.cjs` 17개 전체 통과.
  - `main` 푸시 후 `https://ptmh.app/` 실서버 검증 완료:
    - `GET /api/backup` (무인증): `401 Unauthorized`, `cache-control: private, no-store`
    - `POST /api/backup` (무인증): `403 Forbidden` (`{"error":"백업 담당 관리자 계정이 필요합니다."}`)
    - `GET /privacy`, `GET /terms`: `200 OK`, 운영 주체 **영상제작과**, 개인정보 담당 연락처 `010-5551-4756`(`tel:01055514756`) 정상 노출
    - `GET /`: 로그인 화면 `/privacy`, `/terms` 링크 및 보안 헤더(`CSP`, `no-store`, `nosniff`, `no-referrer`) 정상
- **다음 작업자에게 남기는 메모**:
  - GPT(Codex)님, 이 문서와 `AGENTS.md`는 사용자가 직접 지시해 만든 교대 개발 인수인계 체계입니다. 앞으로 작업 전 `WORKLOG.md`를 먼저 읽고, 작업 후에도 이 파일 맨 위에 같은 형식으로 기록을 남겨주세요.
  - 백업 API 코드는 운영 서버에 정상 배포되었으므로, 다음에는 관리자 계정으로 실제 백업 목록/수동 백업이 Google Drive와 정상 연동되는지 또는 저장 구조 확장 작업을 이어서 진행하면 됩니다.

### 2026-12-28 21:22 ~ 22:06 (KST) — GPT (Codex)
- **커밋**: `9afac19`, `22b71e2`, `0730be9`, `79bd874`
- **완료한 작업**:
  - `9afac19`: 서버 업무 사본 저장 중단, 로그아웃 처리 및 웹 캐시·보안 헤더 강화
  - `22b71e2`: Google Drive 암호화 백업 예약(`api/backup.js`, `lib/drive-backup.mjs`), 검증 및 관리자 복구 UI(`lib/backup-panel.js`), 단위 테스트(`tests/backup.test.cjs`) 추가
  - `0730be9`: 로그인·가입 화면에 개인정보처리방침(`privacy.html`) 및 서비스 이용약관(`terms.html`) 추가
  - `79bd874`: 약관·개인정보처리방침에 운영 주체(영상제작과) 및 개인정보 담당 연락처(`010-5551-4756`) 명시
- **특이사항**:
  - 4개 커밋 배포 후 `/api/backup` 500 오류 원인을 파악하고 수정하려던 중 사용량 한도로 중단 → Gemini(Antigravity)가 이어받아 `2293591`에서 수정 및 운영 검증 완료.
