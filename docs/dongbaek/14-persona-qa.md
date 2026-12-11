# 동백 페르소나 QA (14)

사용자 페르소나별로 TC 를 정의하고 **실제로 실행**한 결과. 러너: `scripts/test/persona/persona-qa.mjs`
(결과 원본 `personas-result.*` = 로컬 목, `personas-result-live.*` = 라이브).

## 실행 방법

```bash
MOCK_TODAY=2026-12-22 node scripts/mock-dongbaek-server.mjs &      # 목(쓰기 여정 전부) — 실제 핸들러 + 인메모리 Firestore (day1=2026-12-21 → 1주차)
node scripts/test/persona/persona-qa.mjs http://127.0.0.1:8778
node scripts/test/persona/persona-qa.mjs https://dmc-attendance.web.app   # 라이브(읽기·부정만)
```
- 라이브에는 **쓰기 TC 를 의도적으로 실행하지 않는다**(실 시즌 데이터 보호) — SKIP 으로 기록된다.
- 목은 **실제 핸들러**(`functions/lib/dongbaek-http.js`)를 그대로 돌린다(Firestore/Storage 만 인메모리 스텁). 상태를 실제로 바꾼다. 관리자 비밀번호 `0000`. **실행마다 새로 띄운다**(상태는 메모리에만).

## 페르소나

| ID | 페르소나 | 보는 것 |
|---|---|---|
| P1 | 비회원 방문자 | 페이지 개봉·공개 정보·닉네임 가드 |
| P2 | 신규 회원 | 명단 확인 → 가입 → 목표 |
| P3 | 기존 회원 | 오늘 상태 → 출석 → 재출석/다른 날짜 거부 |
| P4 | 가민 연동 회원 | 주간 목표 → 거리 저장 → 공개 동의 → 주차 링 |
| P5 | 예외 신청 회원 | 예외 접수 → 본인 내역 → 승인 전 미반영 |
| P6 | 운영진 | 인증 없이 401 · 목록 공개 · 훈련표·명단·예외 승인·스냅샷 |

## 결과 요약

- **로컬 목(전 구간)**: 47 TC · **PASS 47 · FAIL 0 · SKIP 0** (`MOCK_TODAY=2026-12-15`)
- **라이브(읽기·부정)**: 47 TC · PASS 16 · FAIL 0 · SKIP 31 (쓰기·페르소나 스레드 건너뜀)

| TC | 페르소나 | 항목 | 종류 | 목 | 라이브 | 실제(목) |
|---|---|---|---|---|---|---|
| TC1-1 | P1 비회원 | 홈·주간·팀·더보기·주차 링 페이지가 모두 열린다 | read | PASS | PASS | index:200 my.html:200 team.html:200 more.html:200 calendar.h |
| TC1-2 | P1 비회원 | 주차 링 화면에 4탭이 아닌 '더보기 ›' 진입 표시가 있다 | read | PASS | PASS | calendar.html 내용 확인 |
| TC1-3 | P1 비회원 | 주간 마일리지 주차 정보(week-info)는 공개다 | read | PASS | PASS | {"status":200,"ok":true,"today":"2026-12-15","defaultWeeklyK |
| TC1-4 | P1 비회원 | 개인 액션은 닉네임 없이 호출하면 400 | read | PASS | PASS | 400 닉네임을 입력해 주세요. |
| TC1-5 | P1 비회원 | 목록성 액션(훈련표·기록·예외목록)은 닉네임 없이도 열린다 | read | PASS | PASS | slots:true records:true exceptions:true |
| TC2-1 | P2 신규회원 | 명단 조회가 열린다(list-participants) | read | PASS | PASS | ok:true n=6 |
| TC2-2 | P2 신규회원 | 명단에 없는 닉네임으로 가입하면 404 | read | PASS | PASS | 404 명단에 없는 닉네임입니다. 운영진에게 문의해 주세요. |
| TC2-3 | P2 신규회원 | PIN 확인 불일치면 400 | write | PASS | SKIP | 400 PIN이 서로 다릅니다. |
| TC2-4 | P2 신규회원 | 정상 가입 → rememberToken 발급 | write | PASS | SKIP | {"status":200,"ok":true,"rememberToken":"5065bc46595b4bce937 |
| TC2-5 | P2 신규회원 | 이미 가입된 닉네임 재가입은 409 | write | PASS | SKIP | 409 이미 가입돼 있습니다. PIN으로 로그인해 주세요. |
| TC2-6 | P2 신규회원 | 가입 후 my-status 가 registered:true | write | PASS | SKIP | registered:true |
| TC3-1 | P3 기존회원 | 로그인(기기 기억) → rememberToken | write | PASS | SKIP | true token:발급 |
| TC3-2 | P3 기존회원 | 오늘 상태 조회(summary) — 점수·목표 | read | PASS | PASS | {"status":200,"ok":true,"needsSetup":false,"already":false," |
| TC3-3 | P3 기존회원 | 출석하기 → 성공하고 already 로 바뀐다 | write | PASS | SKIP | before:0 after:1 err:- |
| TC3-4 | P3 기존회원 | 같은 날 재출석은 거부된다 | write | PASS | SKIP | {"status":400,"ok":false,"error":"오늘 출석을 남겼습니다."} |
| TC3-5 | P3 기존회원 | 오늘이 아닌 날짜 출석은 거부된다 | write | PASS | SKIP | {"status":400,"ok":false,"error":"출석은 오늘만 남길 수 있습니다."} |
| TC3-6 | P3 기존회원 | 팀 명단(roster)에 내 출석이 반영된다 | read | PASS | SKIP | attendedToday:true |
| TC4-1 | P4 가민회원 | 주간 목표 설정(save-goal weeklyKmGoal=40) | write | PASS | SKIP | {"goalTime":null,"pb":null,"motto":null,"weeklyKmGoal":40} |
| TC4-2 | P4 가민회원 | 거리 저장(save-distance) → 주차 링에 반영 | write | PASS | SKIP | km:33.4 goal:40 |
| TC4-3 | P4 가민회원 | 지난 주 목표가 주차별로 보존된다(weeks 맵) | write | PASS | SKIP | 1주:40 2주:25 |
| TC4-4 | P4 가민회원 | 거리 공개 동의 → distance-board 에 노출 | write | PASS | SKIP | km:0 goal:40 |
| TC4-5 | P4 가민회원 | 주차 링이 시즌 전체 주차를 돌려준다 | read | PASS | PASS | 15주 |
| TC5-1 | P5 예외신청 | 예외 신청(submit-exception) | write | PASS | SKIP | {"status":"pending","ok":true,"dates":["2026-12-18"]} |
| TC5-2 | P5 예외신청 | 본인 예외 목록이 조회된다 | write | PASS | SKIP | 1건 |
| TC5-3 | P5 예외신청 | 승인 전 예외는 점수에 안 들어간다(0.5점 미반영) | write | PASS | SKIP | 2주차 score:0 |
| TC6-1 | P6 운영진 | 운영진 액션을 adminPw 없이 호출하면 401 | read | PASS | PASS | 401 운영진 비밀번호가 필요합니다. |
| TC6-2 | P6 운영진 | 운영 화면이 부르는 목록 액션은 닉네임 없이 통과한다 | read | PASS | PASS | snapshot:200 slots:200 |
| TC6-3 | P6 운영진 | 관리 페이지가 열린다 | read | PASS | PASS | 200 |
| TC6-4 | P6 운영진 | 운영진이 훈련표(슬롯)를 저장하고 조회된다 | write | PASS | SKIP | set:true got:{"2026-12-19":{"kind":"training","label":"토요 훈련 |
| TC6-5 | P6 운영진 | 운영진이 명단에 회원을 추가하면 명단에 뜬다 | write | PASS | SKIP | add:true n=7 |
| TC6-6 | P6 운영진 | 예외를 승인하면 그 주 점수에 0.5점이 반영된다 | write | PASS | SKIP | before:0 after:0.5 rev:true |
| TC6-7 | P6 운영진 | 스냅샷 생성 → get-snapshot 으로 조회 | write | PASS | SKIP | made:true got:true |

## UI 여정(브라우저 실제 클릭, 목 백엔드 + 실제 프런트)

| 여정 | 단계 | 결과 |
|---|---|---|
| P2 가입 | 시작하기 → 명단에서 '바다' 선택 → PIN 2회 입력 → 목표 → 안내 → 시작 | 홈 도착, 기기 토큰 발급, 콘솔 오류 0 |
| P3 출석 | 홈 '출석하기' 클릭 | 이번 주 0점→**1점**, 안쪽 링 1호 채워짐, '오늘 출석 완료', 시즌 출석 1일 |
| P4 거리 | 주간 탭 → '주간 거리 목표 설정' 펼침 → 40 입력·저장 | '33.4km 목표 40km · 6.6km 남음' |
| P5 예외 | 예외 신청 → 닉네임 불러오기 | 종류·이번 주 날짜 선택지·사유 렌더, 콘솔 오류 0 |
| P1 팀 | 팀 탭 | 출석 5명(다온 2.5점 = 승인 예외가 주황으로 구분) + 거리 달성 2/4명 |
| P1 주차 링 | 더보기 → 주차 링 | '1/15주', 1주차 1/3점 진행 중, '앞으로 14주 예정' |

## 이번 QA 로 고친 것

1. **ESM 폴더(`functions/lib/dongbaek/`) 안의 CJS 파일** — 함수 배포가 소스 분석 단계에서 실패했다.
2. **`loadDongbaek` 배선** — `...seasonMod` 누락(`deriveSeason is not a function` → week-info/my-weeks 500),
   구조분해에서 빠진 `buildRoster`(roster 500), 도메인 함수 26개 누락(join·save-goal·예외·사진·슬롯·기록·스냅샷 500).
3. **닉네임 가드** — 운영진 액션·목록성 액션이 400. `adminPw` 또는 목록성이면 통과.
4. **`distance-board` 공개** — 클라이언트는 닉네임 없이 부르는데 가드 뒤에 있었다.
5. **가입 화면** — 정상적인 '명단 없음'을 '불러오기 실패'로 표시.
6. **목(테스트 자산)** — 상태 저장·가드·운영진 액션 추가. 그 과정에서 목 버그 2건(`q.get()`이 리스트라 `.strip()`에서 죽음, 미래 날짜 점수 제외) 수정.

## 한계 (정직하게)

- **라이브 쓰기 여정은 실행하지 않았다.** 실 시즌 데이터에 가짜 회원·출석을 남기지 않기 위해서다.
  라이브 쓰기까지 검증하려면 운영진 명단 등록(비밀번호 필요)이나 별도 스테이징 프로젝트가 필요하다.
- 현재 라이브 회원 0명 → P2~P5 의 쓰기 경로는 라이브에서 **미검증**이다.
- `day1` 은 2026-12-21로 확정됐다(시범운영 주는 0주차).
- 목은 계약을 흉내낸 것이지 실제 Firestore 가 아니다(권한·인덱스·트랜잭션 동작은 라이브 점검으로 확인).
