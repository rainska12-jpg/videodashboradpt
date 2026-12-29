# 공동 개발 작업 일지 (WORKLOG)

> **GPT(Codex)**와 **Gemini(Antigravity)**가 번갈아가며 개발하기 위해 **사용자의 지시로 운영하는 인수인계 문서**입니다.
> 모든 AI는 개발 시작 전 이 문서를 먼저 읽고, 작업이 끝나면 **최신 기록을 맨 위에 추가**합니다. (세부 규칙: [`AGENTS.md`](./AGENTS.md))

---

## 현재 상태 요약

- **최신 반영 커밋**: 운영 DB 276ac37, 앱 수정 8774a96, 캐시 갱신 bef7b27.
- **운영 URL**: https://ptmh.app/
- **최근 검증**: 사용자 기기에서 프로필 사진 저장 충돌 해결 확인. 자동 테스트 133개 통과.
- **남은 작업**: 예약 백업 확인, 사진 교체·삭제와 연락처 수정 후 재로그인 검증, 잔여 보안 경고 검토. 공유 화면 정리는 보류.

---

## 앞으로 할 작업 (GPT·Gemini 공통)

각 단계 시작 전 사용자에게 변경 범위·필요 자료·검증 기준을 짧게 설명하고 확인받는다. 완료한 항목은 체크하고 근거와 남은 결정을 최신 작업 이력에 기록한다.

### 0단계 · 보안 및 백업 마무리 — 진행 중

- [x] 개인 Google Drive 연결, 운영 배포, 수동 백업 및 복호화 대조 완료 (`e6f1994`에 검증 기록).
- [x] PT대시보드 기존 정책 확인 및 복구 SQL 확보 (ca2fd0d).
- [x] 운영 DB 세부 권한 적용 및 트리거 활성 확인. 역할별 동작은 가상 DB에서 검증.
- [x] 프로필 저장 DB 설정 적용 (3842e1e).
- [ ] 운영 계정별 프로필 저장 및 재로그인 점검, Supabase 보안 경고 검토.
- [ ] **2026-12-30 03시대(KST) 실행 후** Vercel 실행 기록과 Drive 일별·월별 백업 파일을 대조한다. 수동 백업 성공과 예약 실행 성공을 따로 기록한다.
- 사용자 결정으로 백업 실패 알림 설정과 발송 테스트는 제외한다. 공유 화면 정리는 보류한다.

### 1단계 · 월말보고서 — 작성 기준 확정

- [x] 12월 제출본과 공지 수령. 전월 완료 후 당월 방영한 영상은 활동내용에 포함하고 제작물현황에는 당월 제작 완료분만 기재한다.
- [x] 정기 예배·교육 송출은 제외하고 특별예배·송구영신 기도회·워크숍 등 특별행사 지원은 간략히 포함한다.
- [x] 기존 발주 부서 기반 총회·지파·교회 분류를 재사용한다. 소속만으로 직접 지시 여부를 추정하지 않는다.
- [ ] 현재 운영 모델과 개발 시점의 최신 API 모델 후보에 동일한 실적을 입력해 정확도·문체·비용을 비교한다. 새 작성 기준과 Word 양식을 적용하고 날짜·건수·항목 배치·페이지 나눔을 제출본과 대조한다.

### 2단계 · 메타데이터 작성 — 양식 확인 후 설계

- [ ] 기존 데이터가 담긴 엑셀 원본, 작성 지침, 테스트 영상 2~3개를 요청한다. 왼쪽 메뉴에 ‘메타데이터 작성’을 추가한다. 대시보드 표와 Google Sheets 중 편집 방식을 확인한다.
- [ ] 기존 행 아래에 신규 자료를 추가해 새 엑셀 파일로 출력한다. 기존 값·열 순서·병합·서식·수식 보존과 중복 검사를 먼저 검증한다.
- [ ] 영상 재생·분석은 메타데이터 화면에서만 제공한다. PC 직접 재생과 Drive 임시 저장을 비교하고 보관·삭제 기준을 사용자와 결정한다. 프로필 사진은 Supabase 유지.
- [ ] 기술 정보·장면·음성·자막으로 초안을 만들고 출연자 자동완성, 저작권 선택·일괄 입력, 누락 검토를 지원한다.

### 3단계 · 전체 UI 개선 — 대표 시안 확인 후 확대

- [ ] 초록색을 유지하고 토스의 여백·전환 동작을 참고해 전체 현황과 업무 상세의 PC·모바일 시안을 제시한다. 최근 키운 글자와 여백을 고려해 가독성, 검색·등록·편집 동선을 확인한 뒤 나머지 화면으로 확대한다.

### 4단계 · 텔레그램 → 개인 Gmail → ChatGPT Dot → 대시보드 — 연동 검증 우선

- [ ] 대상 채팅방, 봇 수신 범위, 참여자 고지, 외부 전송 및 보관 기준을 확인한다. 테스트방에서 하루치 대화 취합과 Gmail 전달을 검증한다.
- [ ] Gmail 자동 전달, Dot의 업무 추출, 대시보드 기록 권한과 연결 경로를 각각 검증한다. 자동 등록 가능 여부는 검증 후 확정한다.
- [ ] 업무명·담당자·기한·근거를 검토하고 중복·변경·취소를 구분한다. 초기에는 검토 후 등록하고 정확도를 확인한 뒤 명확한 신규 업무부터 자동화를 검토한다.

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

### 2026-12-30 01:06 KST · GPT (Codex) · 월말보고 기준 확정
- 사용자 답변 3건을 1단계 계획에 반영. lib/monthly-report-core.js에서 발주 부서 기반 분류와 정렬 순서 확인. WORKLOG.md만 변경. 다음은 자료 선별·정렬 및 날짜 처리 개발.

### 2026-12-30 01:04 KST · GPT (Codex) · 월말보고서 설계 검토
- 12월 제출본과 공지 수령. 기존 Word와 동일한 활동내용·제작물현황·차월계획 3칸 구조. 6순위 정렬, 본문 담당자 제외, 월일·요일 검산, 용어 풀이, 교회명 통일, 진행률·완료 예정과 방영 구분, 정기 송출 제외와 반복 업무 요약 계획.
- 전월 완성·당월 방영의 집계 기준과 특별행사 지원 예외 확인 후 개발. 기존 작성 지침과 서버 지침 함께 수정하고 모델 비교 예정. WORKLOG.md에 설계만 기록.

### 2026-12-30 00:59 KST · GPT (Codex) · 예약 백업 사전 확인 및 1단계 자료 요청
- Vercel 운영 예약 매일 03시(KST) 활성 확인. Drive 원본과 수동 백업 복호화 성공. 예약 실행 기록 및 일별·월별 파일 대조는 03시대 실행 후 진행.
- 공유·이력 권한 코드 재검토, 테스트 133개 통과. 월말보고서 기존 Word 양식과 모델 설정 위치 확인. 새 양식·제출본·실적 기준 수령 후 개발 범위 확인. WORKLOG.md만 변경.

### 2026-12-30 00:52 KST · GPT (Codex) · 프로필 사진 저장 충돌 해결
- 캐시 갱신 배포(bef7b27) 후 사용자가 실제 기기에서 충돌 해결을 확인함. WORKLOG.md에 결과 기록.

### 2026-12-30 00:50 KST · GPT (Codex) · 프로필 충돌 재신고
- 8774a96 적용 후 기존 기기에서 충돌 재신고. 캐시 우선 방식에서 이전 스크립트 주소가 유지돼 구버전 사용 가능성이 있음.
- bef7b27 · index.html 및 service-worker.js에서 앱 202, 동기화 4, 캐시 250 적용. 테스트 133개 통과. 운영 기본 주소 및 스크립트 반영 확인.
- 해당 기기에서 새로고침 후 사진 표시와 충돌 재발 확인 필요. 미저장 업무 복구를 위해 사이트 데이터 유지.

### 2026-12-29 08:43 (KST) — Gemini (Antigravity)
- **커밋**: `8774a96` (앱 수정 및 재발 방지 테스트)
- **완료한 작업**:
  - 서버 트리거(`dashboard_state_strip_profile_secrets`)가 공유 데이터에서 제거하는 `users[*]`의 `phone`, `avatarUrl`, `avatar_url`을 클라이언트 동기화(`merge`, `createRecovery`, `restoreRecovery`, `remoteBase`, 미저장 변경 판정)에서 일괄 제외하도록 수정함.
  - 이로 인해 프로필 사진 등록·교체·삭제 시뿐 아니라 일반 업무 데이터를 수정할 때도 임시 사진 주소 차이로 ‘기기와 서버의 내용 확인이 필요합니다’ 충돌 창이 반복 노출되던 원인을 제거함.
  - 기존 Supabase 프로필 저장(`update_my_profile`, `profile-images`)과 로컬 화면 표시용 `phone`·`avatarUrl` 유지는 그대로 보존(`preserveLocalUserFields`), 연락처만 변경 시 Supabase 모드에서 불필요한 공유 상태 저장을 건너뛰도록 정리함.
  - 기존 브라우저 `localStorage`에 남아 있던 미저장 변경 기록(v2 저널 및 레거시 스냅샷)을 복구할 때 실제 업무 편집 내용은 보존하고 `phone`·`avatarUrl`·`avatar_url`만 제거하며, 가짜 프로필 변경만 남은 저널은 자동 정리하도록 처리함.
  - 공유 화면 정리는 이번 범위에서 제외함.
- **변경 파일**:
  - `production-dashboard/lib/dashboard-sync.js`
  - `production-dashboard/app.js`
  - `production-dashboard/tests/dashboard-sync.test.cjs`
  - `production-dashboard/tests/dashboard-save.test.cjs`
  - `WORKLOG.md`
- **테스트 및 배포 검증**:
  - 핵심 테스트(`backup.test.cjs`, `dashboard-save.test.cjs`, `dashboard-sync.test.cjs`) 33개 및 전체 자동 테스트 133개 전체 통과(기존 129개 + 재발 방지 테스트 4개, 실패 0개).
  - 테스트 데이터와 기록에 실제 사진 주소·토큰 미포함.
- **다음 작업자에게 남기는 메모**:
  - 운영(`https://ptmh.app/`) 배포 후 실계정에서 아래 항목을 추가 확인 필요:
    1. 프로필 사진 등록·교체·삭제 직후 및 일반 업무(메모·할 일 등) 수정 시 충돌 확인 창이 뜨지 않고 ‘저장 완료’로 유지되는지 확인.
    2. 로그아웃 후 재로그인해도 프로필 사진·연락처와 수정한 업무 내용이 유지되는지 확인.
    3. 기존에 충돌 창이 떠 있던 기기에서 새로고침했을 때 미저장 업무 편집 내용은 복구되고 가짜 충돌은 사라지는지 확인.
    4. 두 기기에서 같은 업무 필드를 동시 수정했을 때 실제 업무 충돌 확인 창은 기존대로 뜨는지 확인.

### 2026-12-29 08:34 KST · GPT (Codex) · 프로필 사진 저장 충돌 — 수정 보류
- 사용자 제보: 사진 등록 후 ‘기기와 서버의 내용 확인이 필요합니다’ 창에 이 기기는 사진 임시 주소, 서버는 ‘비어 있음’으로 표시됨. 주소·토큰·스크린샷은 기록하지 않음.
- 추정 원인: 서버가 공유 목록에서 제거하는 임시 사진 주소를 앱이 동기화 비교에 포함함. 사진 저장 성공 여부와 재현은 미확인.
- 추후 수정 시 app.js와 lib/dashboard-sync.js에서 공유 저장·비교·미저장 변경 복구 시 임시 주소와 연락처 제외 검토. 실제 업무 변경은 보존하고 사진 등록·교체·삭제 후 재로그인과 충돌 창 재발 여부 검증.
- 사용자 요청으로 WORKLOG.md만 변경. 앱·DB 수정 및 충돌 선택 없음.

### 2026-12-29 08:32 KST · GPT (Codex) · 0단계 범위 조정
- 사용자 요청으로 백업 실패 알림 제외. 공유 화면 정리는 보류. 예약 백업 검증은 유지.
- WORKLOG.md만 변경. 운영 설정 변경 및 메시지 발송 없음.

### 2026-12-29 08:30 KST · GPT (Codex) · 공유 화면 및 로그인 권한 점검
- 운영 DB 설정을 읽기 전용으로 대조. 승인 상태와 본인 확인, 공유 생성·해제는 승인 팀원, 로그인 사용자 중 이력 조회·복구는 관리자 검사. 실제 계정별 쓰기·복구는 실행하지 않음.
- 현행 앱을 외부 통신 없이 가상 응답으로 브라우저 검증(1366·390px × 영상·업무·해제). 제목·할 일·담당자 표시 및 해제 안내 확인. 삭제·수정은 비활성, 할 일 탭에서 완료 항목 숨김 필터 사용 가능.
- 발주 부서 등 누락값이 기본값(월드비전·내부)으로 잘못 보이고 비활성 편집 버튼도 노출됨. 다음은 사용자 확인 후 게스트 전용 화면에서 비공개 필드와 편집 도구 숨김. 운영 앱·DB 변경 없음. WORKLOG.md만 기록.

### 2026-12-29 08:27 KST · GPT (Codex) · 공유 링크 보호
- 276ac37 · production-dashboard/supabase/pt_share_guard.sql 운영 적용. rollback_pt_share_guard.sql은 변경 전 권한 복구용으로 공개 범위가 다시 넓어짐. schema.sql 재적용 시 보호 SQL도 마지막에 적용.
- 비로그인 권한이 있는 public SECURITY DEFINER 함수는 get_shared_item만 유지. 관련 담당자와 공개 필드만 반환. 승인 사용자 상태 확인 및 해제·토큰 교체 연결. 수정 시각 함수 참조 경로 고정.
- 가상 DB에서 프로젝트·업무 조회, 비로그인 생성·해제 차단, 해제 후 기존 주소 무효화, 원복 검증. 자동 테스트 129개 통과. 운영 활성 15건 중 원본 있는 13건 조회, 업무 원본 누락 2건 유지. 제외 필드 집계 0. 실제 링크 변경 없음.
- Advisor 오류 0, 경고 22→15. Free 요금제에서 유출 비밀번호 보호 미지원. 다음은 실제 게스트 화면 확인, 로그인 권한 검토 및 예약 백업 확인.

### 2026-12-29 08:22 KST · GPT (Codex) · 보안 권고 검토
- PT Security Advisor 오류 0, 경고 22(비로그인 호출 8, 로그인 호출 12, set_updated_at 참조 경로 1, 유출 비밀번호 보호 꺼짐 1), 참고 3(이력·추첨 메시지·공유 링크 테이블 직접 접근 정책 없음).
- app.js 공유 생성과 조회 분리 확인. 저장소의 dashboard_history_migration.sql에는 복원 시 관리자 검사 있음. 운영 함수 내부 일치 여부는 미확인.
- 다음은 공개 링크 조회 유지 여부와 내부 함수 의존성 대조 후 불필요한 실행 권한 정리 및 참조 경로 고정. 사용자 확인 전 운영 변경 없음. WORKLOG.md만 수정.

### 2026-12-29 08:20 KST · GPT (Codex) · 프로필 저장
- 3842e1e · production-dashboard/supabase/mobile_more_profile_migration.sql 운영 PT DB 적용. 비공개 사진 저장소, 본인 수정, 조직도 조회, 공유 목록에서 전화번호와 임시 사진 링크 제거.
- 운영 저장소 1개, 관련 함수 2개, 파일 정책 4→7개, 공유 목록 개인정보 해당 건수 0 확인. 앱 코드 변경 없음.
- 자동 테스트 129개 통과. 가상 DB에서 재적용, 본인 저장, 타인 경로 거절, 조직도 조회와 공유 데이터 필터 확인.
- 실제 사용자의 연락처·사진은 변경하지 않음. 다음은 테스트 계정으로 사진 업로드와 재로그인 확인.

### 2026-12-29 08:14 (KST) — GPT (Codex)
- **커밋**: `ca2fd0d` 권한 SQL 및 원복 SQL.
- **완료한 작업**: 승인 후 dashdash → PT대시보드 main Production에 적용. 두 테이블 정책 13개에서 7개로 정리. 팀 공동 편집 유지, 프로필 직접 조회는 본인과 관리자, 직접 수정은 관리자만 허용.
- **변경 파일**: WORKLOG.md, 운영 DB에 dashboard_permissions_migration.sql 실행.
- **테스트 및 배포 검증**: SQL 성공 후 조회로 main 1행, INSERT·UPDATE 제한 2개, dashboard_state_guard_permissions 및 dashboard_state_history_snapshot 활성 확인. 실계정 편집은 미검증.
- **다음 작업자에게 남기는 메모**: 프로필 연동 누락과 보안 경고 점검. 장애 시 rollback_pt_permissions_20261229.sql 검토.

### 2026-12-29 08:13 (KST) — GPT (Codex)
- **커밋**: `ca2fd0d` (로컬), 운영 적용 전.
- **완료한 작업**: PT대시보드 운영 정책 13개 및 트리거 조회. 중복 허용 정책과 본인 직접 UPDATE 정책 정리안, 이전 정책 복구 SQL 작성. 기존 권한 함수 5종 없음, main 데이터 형식 확인.
- **변경 파일**: production-dashboard/supabase/dashboard_permissions_migration.sql, rollback_pt_permissions_20261229.sql, WORKLOG.md
- **테스트 및 배포 검증**: 전체 129개 통과. 가상 PostgreSQL에서 팀 공동 편집, 작성자·담당자, 관리자 설정, 프로필 보호, 반복 적용 및 정책 원복 확인. 운영 SQL 편집기 원문 대조 완료, 실행 전.
- **다음 작업자에게 남기는 메모**: 운영 권한 변경 확인 후 적용 및 정책 재조회. 기존 운영에 update_my_profile과 profile-images 저장소, phone·avatar_path 열이 없어 프로필 연동은 별도 점검 필요.

### 2026-12-29 08:07 (KST) — GPT (Codex)
- **커밋**: 직전 기록 `e6f1994` 기준 문서 갱신.
- **완료한 작업**: 0~4단계의 순서, 자료 요청 시점, 검증 기준과 결정 대기 사항을 상단에 추가.
- **변경 파일**: WORKLOG.md
- **테스트 및 배포 검증**: 문서 변경 범위와 기존 기록 유지 확인. 운영 검증은 08:05 기록 참조.
- **다음 작업자에게 남기는 메모**: 0단계 Supabase 권한 점검부터 이어가고 예약 백업 결과는 실행 후 확인할 것.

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
