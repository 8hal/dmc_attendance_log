# 13. 참고 — 유사 디자인 원칙과 토큰

> `12-design-principles.md`의 10원칙과 맞닿은 **외부 사례·표준**. 각 항목에 **동백이 이미 한 것 / 아직 안 한 것**을 표시한다. 조사 시점 2026-12.

---

## 1. 진행 링의 "초과 달성" — Apple Activity Rings

동백의 3호 링(목표 3점 → 초과 덧칠 → 7/7 만개)과 가장 가까운 실제 사례.

- 원형 = 목표의 100%. **초과하면 형식을 바꾸지 않고 "두 번째 랩"을 겹쳐 그린다** — 초과 달성을 기본 형식 안에서 표현.
- 목표의 2·3·4배(200%/300%/400%)를 **별도 업적**으로 둔다.
- HIG는 **"링 색을 절대 바꾸지 말라"**고 규정한다(어디서 보든 같은 모습). → **동백은 반대로 단계마다 색을 바꾼다.** 의도적 차이다: 동백에서 색은 곧 단계 신호다.
- "거의 다 찬 원은 부드러운 알림이 된다"(goal-gradient effect) — 원칙 3의 근거.
- "이렇게 쓰면 매일을 시험으로 만들지 않고 장기 활동 패턴을 지지한다" — 원칙 1과 같은 문장.
- 출처: [Apple HIG — Activity rings](https://developer.apple.com/design/human-interface-guidelines/activity-rings), [Apple 활동 배지(Move 200/300/400%)](https://www.macworld.com/article/231140/how-to-get-all-of-the-apple-watch-activity-challenge-badges.html)

**동백**: 이미 반영(3호 링 + 분홍 덧칠 + 금색 만개). Apple과 다른 점은 **색 변경을 신호로 쓴다**는 것뿐.

## 2. 초과분 시각화의 일반 패턴

- "두 번째 랩을 더 진한 색으로, 또는 `120%` 라벨로 보여준다."
- "100% 초과 구간에 보조 효과(헤일로·글로우). 100%를 넘으면 **금색 글로우**를 준다."
- 출처: [Radial bar chart — values over 100%](https://www.data-illustrator.com/radial-bar-chart-when-circular-bars-make-sense/), [Wearables — activity rings](https://webiano.digital/knowledge-base/wearables/activity-sleep-metrics/activity-rings/)

**동백**: 7/7에서 **금색 + 꽃**. 같은 계열의 해법이다.

## 3. 해빗 트래커 UX 원칙 (실무 글)

- 체크인은 **한 번의 탭, 큰 타깃, 즉시 상태 변화, 확인창 없음** → **원칙 4**.
- **상태는 2개가 아니라 3개 이상이어야 한다** — "아직 안 함"과 "빠짐"은 다르다. 그리고 **색만으로 구분하지 않는다**(색각 이상 대응) → 동백 요일 도트가 4상태(출석/예외/미출석/예정)인 것과 일치. **단, 동백은 색만 쓴다 → 보완 필요.**
- **인플레이션 금지** — 스트릭·레벨·포인트·배지·리더보드가 한 화면에 있으면 아무것도 의미가 없다. 제품이 요구하는 **하나**를 골라라 → **원칙 8**.
- **적게 보여주기** — 분석을 늘리는 건 "부족함을 느낄 방법"을 늘리는 일이기도 하다 → **원칙 1**.
- **불완전함을 전제로 설계** — "14일 중 10일"이지 "스트릭 끊김"이 아니다. 하루 빠졌다고 0으로 리셋하지 않는다 → 동백의 **예외 0.5점 + 주 단위 리셋**.
- **동기 유형에 맞춰라** — 자기관리 제품은 **지지형(supportive)**, 성취 제품은 경쟁형 진행. 러닝 클럽은 지지형 → **원칙 8**(순위 없음).
- 출처: [Habit tracker UI — check-in·streak·progress](https://www.mobileappdesign.io/blog/habit-tracker-ui), [Progression systems that build daily habits](https://www.themasterly.com/blog/progression-systems-that-build-daily-habits.md), [Habit tracker retention design](https://synvexlabs.co.za/blog/habit-tracker-app-retention-design.html)

**동백**: 대부분 이미 반영. **"색만으로 구분하지 않기"는 아직 안 됨**(요일 도트).

## 4. 디자인 토큰 표준 — W3C DTCG 2025.10

- **3계층**: `primitive`(값) → `semantic`(별칭) → `component`. 테마는 **semantic 계층의 값 스왑**으로 한다.
- **핵심 규칙**: **컴포넌트는 primitive를 직접 참조하지 않는다.** 컴포넌트가 `color.blue.500`을 직접 읽으면 **다크모드가 반년짜리 프로젝트**가 된다.
- 모드는 파일을 복제하지 않고 **한 파일 + 모드 스왑**으로. 런타임은 `<html data-theme="dark">`, 빌드 도구가 모드별 CSS를 낸다(Style Dictionary 등).
- 2025-10에 첫 안정판(Format/Color/**Resolver** 모듈).
- 출처: [W3C Design Tokens Community Group](https://www.w3.org/community/design-tokens/), [DTCG 2025.10 실전 가이드](https://uiarchives.com/blog/design-tokens-w3c-spec-guide), [Design tokens 2026](https://horizonx.so/blog/design-tokens-guide-2026)

**동백 — 2026-12 적용 완료**
- 문제였던 상태: `theme.css`가 **이름만 semantic이고 값은 리터럴** + primitive 계층 없음 + 모드 없음. `team.html`이 `#dbe3ec`를 하드코딩.
- → **라이트 테마에서 미출석 칸이 안 보였던 버그가 정확히 이 구조 때문에 났다.** 컴포넌트가 자기 배경을 모른 채 색을 직접 고른 결과다.
- **적용**: `theme.css`를 **primitive(`--p-*`) / semantic(`--*`) 2계층 + `[data-theme="dark"]`** 로 재작성하고, 하드코딩 색을 전부 토큰으로 흡수했다. 배경 맥락별로 그룹을 나눴다 — `--on-ink-*`(다크 히어로) · `--wd-*`(라이트 카드) · `--on-accent`(시안 채움) · `--on-media-*`(오버레이). 다크 모드는 **2계층 값 스왑만**으로 동작하며 컴포넌트는 손대지 않았다(미리보기 `?theme=dark`, `tabbar.js`가 `data-theme`를 붙인다).
- 남은 것: 요일 칸이 아직 **색만으로** 구분된다(색각 대응 필요).
  - 초안 검토(2026-12): 요일 칸 4상태 중 3개가 '채움'이고 **출석(시안)·예외(주황)는 명도가 0.63/0.68로 비슷해 색을 못 보면 같은 점**이 된다. 나머지 둘(미출석=회색 / 예정=빈칸)은 이미 채움·빈칸으로 구분된다 → 고칠 지점은 **출석↔예외 한 쌍**.
  - **최소 조치안**: `.wd.exception { border-radius: 50% }` (+ 기본 모서리 `3px→2px`). 형태 채널 하나를 더하는 2줄.
  - **하지 않기로 한 것**: 미출석 더 옅게 + 예정 점선까지 — 10px에서 점선이 안 읽히고 노이즈만 늘어남(렌더 확인).
  - **미적용 — 사용자 결정 대기.**

## 5. 쓸 수 있는 스킬

| 스킬 | 상태 | 언제 |
|---|---|---|
| `claude-design` | 설치됨 | **Surface-First**(색을 만지기 전에 화면 종류 하나를 먼저 정한다)와 **Slop Diagnostic 10가지**가 특히 유용 |
| `popular-web-designs` | 설치됨 | 54개 실제 시스템의 토큰·타이포 어휘. `apple.md`가 링 계열의 원본 |
| `design-md` | **미설치 — 설치 가능** | DESIGN.md 토큰 스펙 작성·검증·**DTCG 내보내기**·WCAG 대비 검사. `hermes skills install official/creative/design-md` |

### `claude-design`에서 바로 가져올 것

- **Surface-First** — 화면 종류를 먼저 한 줄로 선언하고 시작한다. 동백 홈은 **Command/Operate**(행동 유도), 팀은 **Monitor**(상태 관찰). **히어로 + 3카드 조합은 Decide/Learn에서만 옳다** — 다른 화면에서 그 조합이 나오면 그게 AI 디자인 상투구의 1번 신호다.
- **Slop Diagnostic 10가지**(점수화) — 기술 그라디언트, 기본 보라색, 동일 무게 기능 3카드, 좌측 색 띠, 근거 없는 블러, 장식용 거대 숫자, 아이콘 토퍼, 무조건 중앙 정렬, 기본 폰트, **화면 종류와 안 맞는 구성**. 동백의 "하지 않는 것"과 크게 겹친다.

## 6. 피드백 방식 — 토스트 / 인라인 / 모달 (표준)

같은 "저장됨"을 화면마다 토스트·안내 문구·팝업으로 다르게 알리면 사용자는 매번 다른 걸 확인하게 된다. **어떤 방식으로 알릴지 정해 둔다**(원칙 11).

- **Inline** — 문제가 한 필드/한 영역에 속하고 고쳐질 때까지 남는다. **폼 검증은 인라인이 기본**(NN/g: "inline validation whenever possible", 필드 옆). **오류를 토스트에 넣지 않는다** — 사라지면 사용자가 원인을 못 본다(모바일 실측 사례: 5초 뒤 사라진 오류를 못 보고 5분 대기).
- **Toast** — 이미 일어난 일의 확인. 행동이 필요 없고 스스로 사라진다. **필수 행동을 토스트에 담지 않는다.**
- **Banner** — 페이지/계정 전반에 걸친, 조건이 바뀔 때까지 남는 상태(오프라인 등).
- **Modal** — 사용자가 결정하지 않으면 계속할 수 없을 때만. **정보 전달용 모달은 금지**(결정이 없으면 그냥 장애물).

핵심 질문 둘: **사용자가 행동해야 하나? / 메시지가 곧 거짓이 되나?** → 한 필드=인라인 · 이미 일어난 확인=토스트 · 페이지 전체·지속=배너 · 결정 못 하면 못 감=모달.

출처: [NN/g — 10 Design Guidelines for Reporting Errors in Forms](https://www.nngroup.com/articles/errors-forms-design-guidelines/) · [NN/g — Error-Message Guidelines](https://www.nngroup.com/articles/error-message-guidelines/) · [Infor — Notification](https://design.infor.com/patterns/interactions/notification/) · [Lightning Design System — Interface feedback](https://www.lightningdesignsystem.com/guidelines/notifications/interface-feedback/patterns/) · [Siemens iX — Messaging](https://ix.siemens.io/blog/messaging) · [Toast vs Banner 결정표](https://brainy.ink/paper/toast-vs-banner) · [Carbon — Notifications](https://www.carbondesignsystem.com/building-blocks/core/patterns/notifications)

**동백 적용(2026-12)**: 공용 `dongbaek/toast.js`(`window.DBToast`·`window.DBConfirm`)로 통일했다 — 결과 확인=토스트, 폼 검증 오류=인라인, 되돌릴 수 없는 결정(삭제·연동 해제·로그인 초기화·예외 취소하고 출석)=앱 내 모달, 지속 오류=인라인(예: 주차 링 로드 실패 → `#cal-note`). 네이티브 `alert`/`confirm`/`prompt` **0건**(검수: `grep`).

---

## 권고 (다음 행동)

1. **`design-md` 설치 → 동백 토큰 정리.** `theme.css`를 primitive/semantic 2계층 + light/dark 모드로. 팀 화면 하드코딩 색을 토큰으로 흡수. (원칙 10을 구조로 강제)
2. **요일 도트를 색만으로 구분하지 않게.** 색각 대응 — 모양이나 라벨 보강. (원칙 2를 지키면서 접근성 확보)
3. **새 화면 만들 때 `claude-design`의 Surface-First 한 줄 + Slop Diagnostic**을 먼저 돌린다.
