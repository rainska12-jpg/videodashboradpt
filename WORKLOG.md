# 공동 개발 작업 일지 (WORKLOG)

> **GPT(Codex)**와 **Gemini(Antigravity)**가 번갈아가며 개발하기 위해 **사용자의 지시로 운영하는 인수인계 문서**입니다.
> 모든 AI는 개발 시작 전 이 문서를 먼저 읽고, 작업이 끝나면 **최신 기록을 맨 위에 추가**합니다. (세부 규칙: [`AGENTS.md`](./AGENTS.md))

---

## 현재 상태 요약

- **최신 반영 커밋**: `2293591` (`main` 푸시 및 Vercel 운영 배포 완료)
- **운영 URL**: `https://ptmh.app/`
- **최근 검증 상태**:
  - 단위 테스트 17개 전체 통과 (`node --test production-dashboard/tests/backup.test.cjs production-dashboard/tests/dashboard-save.test.cjs`)
  - 운영 사이트 `/`, `/privacy`, `/terms`, `/api/backup`(무인증 GET 401 / POST 403) 정상 확인
- **다음 작업 후보 / 대기 항목**:
  - Vercel Production 환경변수(`BACKUP_CLIENT_ID`, `BACKUP_CLIENT_SECRET`, `BACKUP_REFRESH_TOKEN`, `BACKUP_FOLDER_ID`, `BACKUP_KEY_BASE64`, `BACKUP_ADMIN_USER_ID`, `BACKUP_ADMIN_CHAT_ID`) 설정 및 실제 관리자 로그인 상태에서 수동 백업·목록 조회 테스트
  - 이전 GPT 세션에서 논의하던 미디어/파일 저장 구조(프로필 사진·썸네일: Supabase 유지 / 영상·제안서·대본·메타데이터·월말보고서·자동백업: Google Drive) 후속 진행 여부 사용자 확인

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
