# AI 협업 개발 규칙 (GPT ↔ Gemini 교대 개발)

> **안내 (지시 주체 명시)**
> 이 문서의 규칙과 기록 체계는 **이 프로젝트의 소유자(사용자)가 직접 지시하여 만든 공식 규칙**입니다.
> 앞으로 이 저장소는 **GPT(Codex)**와 **Gemini(Antigravity)**가 번갈아가며 공동 개발합니다.
> 두 AI 모두 이 규칙을 동일하게 따르며, 다른 AI가 작업한 내용과 의도를 이어받아 일관되게 개발해야 합니다.

---

## 1. 개발 시작 전 필수 절차 (매 세션 시작 시)

1. **작업 시작 전 반드시 [`WORKLOG.md`](./WORKLOG.md)를 먼저 읽으세요.**
   - 직전에 다른 AI(GPT 또는 Gemini)가 무엇을 완료했고, 무엇을 남겨두었는지, 어떤 주의사항이 있는지 먼저 파악합니다.
2. **현재 Git 상태를 확인하세요.**
   - `git status`와 `git log -n 5 --oneline`을 확인해 `WORKLOG.md` 내용과 실제 코드·커밋이 일치하는지 대조합니다.
3. **사전 확인 없이 직전 작업자의 변경을 되돌리지 마세요.**
   - 구조 변경이 필요하면 `WORKLOG.md`에 기록된 맥락을 참고하고 사용자와 합의한 뒤 진행합니다.

---

## 2. 개발 완료 후 필수 절차 (인수인계 기록)

작업(기능 개발, 버그 수정, 배포, 주요 설계 결정 등)을 마치면 **반드시 [`WORKLOG.md`](./WORKLOG.md)의 맨 위(최신순)에 작업 기록을 추가**하세요.

기록에는 아래 항목을 반드시 포함합니다:
- **날짜/시간 (KST)** 및 **작업자** (`GPT (Codex)` 또는 `Gemini (Antigravity)`)
- **완료한 작업**: 무엇을 왜 변경했는지 핵심 요약
- **변경 파일 & 커밋 해시**: 수정·추가·삭제된 주요 파일과 커밋 번호
- **테스트·배포 검증 결과**: 실행한 테스트 및 운영 서버(`https://ptmh.app/`) 확인 결과
- **다음 작업자(GPT/Gemini)에게 남기는 메모**: 남은 할 일, 보류된 결정, 주의사항

> `WORKLOG.md`의 상단 **현재 상태 요약**도 최신 커밋과 남은 할 일에 맞게 함께 갱신하고, 가능하면 작업 커밋과 함께 `main`에 반영해 다음 AI가 바로 최신 기록을 볼 수 있게 유지하세요.

---

## 3. 프로젝트 기본 운영 정보

- **운영 사이트**: `https://ptmh.app/`
- **배포 방식**: GitHub `main` 브랜치에 푸시하면 Vercel로 자동 배포 (`production-dashboard/` 기준)
- **주의사항**:
  - `production-dashboard/`에는 `package.json`이 없습니다. Vercel 서버리스 함수(`api/*.js`, `lib/*.js`)는 반드시 **`.js` 확장자**를 유지하세요 (`.mjs`를 import하면 Vercel 런타임에서 `500 FUNCTION_INVOCATION_FAILED` 오류가 발생합니다).
  - 테스트 명령: `node --test production-dashboard/tests/backup.test.cjs production-dashboard/tests/dashboard-save.test.cjs`
  - **`.DS_Store`는 커밋하지 마세요.**
- **소통 언어**: 사용자에게 안내·질문·요약할 때는 항상 **한국어**를 사용하세요.
