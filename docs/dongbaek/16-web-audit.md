# 동백 웹 검수 자동화 + 이슈 인벤토리

사람이 페이지를 하나씩 보지 않아도 되게, **전 화면을 기계가 훑고** 이슈를 한 곳에 모은다.
문구·톤은 Vale(선례: prose linter), 구조는 audit, 런타임은 헤드리스 크롬 QA(dogfood 방식)가 맡는다.

## 단일 진실 (SSOT)

- **`ssot.json`** — 정책 값(`policies`: 주 목표 3점·예외 0.5·점수 토큰·금지 표현·대회일), **화면별 목적/필수·금지 정보(`screens`)**, 문구 규칙(금지어·톤), 화면 목록, 상태 목록.
- 검사기·Vale·QA 러너가 모두 이 파일을 읽는다. 값을 바꾸려면 **여기만** 고친다.
- 선례: Spec-Driven Development — "스펙이 SSOT, 바뀌면 스펙 먼저".

## 도구

| 명령 | 하는 일 |
|---|---|
| `npm run lint:copy` | `ssot.json` → Vale 스타일 생성 후 **문구(개발 맥락 금지어)·톤(해요체 기본)** 검사 |
| `npm run check:content` | **내용 검사** — 정책값 대조(점수·날짜) · 금지/불필요 정보 · 화면별 **필수 정보 누락** |
| `npm run audit:dongbaek` | **구조 검사** — 미정의 핸들러(무동작) · `type=password` · 접근성(alt/label) |
| `npm run smoke:dongbaek [url]` | **런타임 QA** — 각 페이지 로드 → 콘솔/예외 · 실패요청 · 무동작 · 빈 영역 + **스크린샷 + `qa-output/report.md`** |
| `npm run smoke:dongbaek:live` | 위를 라이브(`/dongbaek`)에 실행 |
| `npm run qa:admin [base]` | **운영 출석부 렌더 확인** — 헤드리스 크롬으로 로그인→출석 탭→주차별·날짜 검색 렌더 + 스크린샷 (목: `mock:dongbaek`) |
| `npm run qa:member-home [base]` | **회원 홈 주 내 출석 확인** — 도트를 눌러 출석 남기기/취소가 실제로 되는지 |
| `npm run check:dongbaek` | 위 전부(문구→내용→구조→런타임) 한 번에. **배포 게이트용** |

- Vale 실행은 `scripts/vale-run.mjs`(PATH 의존 없이 winget 설치 경로 자동 탐색).
- 스타일은 `scripts/build-vale-style.mjs`가 `ssot.json`에서 생성(`styles/Dongbaek/*.yml`).
- QA 리포트는 `qa-output/`(gitignore). 스크린샷은 모바일 뷰(430×900).

### 알려진 함정 (기록)
- **Vale 3.30**: `existence`/`raw`에 항목을 **2개 이상** 넣으면 조용히 무시된다 → 생성기는 **단일 교대 정규식** 한 줄로 낸다.
- 헤드리스 QA는 Node 내장 WebSocket/fetch 사용(의존성 0). `browser_exec` 불안정 호스트에서도 안정.

## 현재 결과 (2026-12-09)

- `lint:copy`: **0건** ✅ — 앱 화면 합니다체 **34곳을 해요체로 통일**(약관 `privacy*`는 합니다체 유지).
- `audit:dongbaek`: **1** — `admin.html:116` `searchDate()` 미정의(조회 버튼 무동작). 구조 이슈.
- `smoke:dongbaek:live`(11페이지): **에러 0**. 빈 영역 경고만(시즌 전 상태라 대부분 정상).

> 톤: 국내 소비자 앱의 사실상 기본은 **해요체**(토스·당근 등). 동백은 해요체 기본 + 약관/경고만 합니다체.
> Vale는 `<script>`를 건너뛰므로 **인라인 JS 안의 사용자 문구**는 `audit`가 `ssot.formalEndings`로 검사한다.

## 이슈 인벤토리

| # | 이슈 | 화면 | 심각도 | 상태 |
|---|---|---|---|---|
| 1 | 운영 **출석 탭 미구현** — `searchDate()` 미정의 + `#weekGrid` 미채움 | admin | 높음 | 미해결 |
| 2 | 톤 혼용 | admin·join | — | **해결**(해요체 통일, `lint:copy` 0) |
| 3 | 상태별 **empty/blocked 화면 미구현**(시즌 전 화면 다수) | 다수 | 중간 | 미해결 |
| 4 | **1일째 날짜 확정 전 노출** | 주차 링·admin | 중간 | 결정 필요 |
| 5 | **벌금 문구 최종**(금액·계좌) | join·index | 낮음 | 결정 필요 |
| 6 | 호스트 전체 `password` 필드(춘백·출석 등) 비번 관리자 충돌 | 다수 | 중간 | 보류(동백만) |
| 7 | `favicon.ico` 404 (라이브 공통) | 전체 | 낮음 | 미해결 |

### 해결됨 (배포 대기 포함)
- 개발 맥락 문구 제거(`자리표시`·`(자리표시)`·`(금액은 시즌 공지)`)
- 동백 PIN·게이트 필드를 `type=text`+마스킹(브라우저 비번 관리자 회피)
- 운영 화면 `prompt()` → 앱 안 비밀번호 모달
- 가입: 가민 안내 삭제 · 목표 시:분:초 입력 · 3필드 필수화

## 절차
1. 이슈는 표에 먼저 적고 우선순위·상태를 정한다.
2. 문구/기능은 묶음으로 수정 → 커밋(스펙 먼저 바뀌면 `ssot.json`도 함께).
3. 배포 전 `npm run check:dongbaek`(문구·구조·런타임) 통과를 게이트로.
