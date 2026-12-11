# 동백 기획 문서

동백 시즌 2027은 2027 서울마라톤(제97회 동아마라톤)을 향한 시즌 출석부입니다. 춘백 시즌3를 닫은 뒤, 그 출석부를 고쳐서 쓰지 않고 새로 만듭니다.

시즌 표기는 **방 이름 + 연도**("동백 시즌 2027")로 하고 전역 시즌 번호를 붙이지 않습니다 — 춘백·동백이 번갈아 나와 번호(s4)가 어색하기 때문입니다. 과거 춘백은 "춘백 시즌3"로 둡니다.

이 폴더는 기획 문서만 담습니다. 앱, 규칙, 함수는 바꾸지 않습니다.

## 문서

| 문서 | 내용 |
|---|---|
| [01-chunbaek-timeline.md](01-chunbaek-timeline.md) | 2026-07-12 개발 시작부터 2026-11-27 쫑파티까지, 무엇을 언제 만들었고 무엇이 깨졌는지 |
| [02-must-have-features.md](02-must-have-features.md) | 동백이 없으면 출석부가 아닌 기능. 이유, 춘백 근거, 인수 조건 |
| [03-nice-to-have-features.md](03-nice-to-have-features.md) | 있으면 좋은 기능. 없어도 시즌은 열 수 있음 |
| [04-new-feature-proposals.md](04-new-feature-proposals.md) | 새 제안과 우선순위. JTBD, 카노, MoSCoW를 같이 씀 |
| [05-PRD.md](05-PRD.md) | 제품 요구사항. 목표, 아닌 것, 사람, 데이터, 권한, 시상, 일정, 위험, 열린 질문 |
| [06-watch-integration.md](06-watch-integration.md) | 워치 연동. 출석과 분리. 가민 Starter 승인됨, 주간 거리는 다음 단계. COROS는 파트너 신청, FIT가 공통 대안. **시계 없는 회원은 수동 거리(기본 공개)** |
| [07-development-report.md](07-development-report.md) | 개발 완료 보고서 |
| [08-migration-guide.md](08-migration-guide.md) | 이관 가이드 (춘백 → 동백) |
| [09-ia-and-scenarios.md](09-ia-and-scenarios.md) | 하단 4탭 IA와 사용자 시나리오 (정상 흐름) |
| [10-states-and-flows.md](10-states-and-flows.md) | 상태 설계 — 온보딩·시즌 전·가민 미연동 등 '정상이 아닌' 상태부터 |
| [11-attendance-policy.md](11-attendance-policy.md) | 출석 정책 — 점수·예외·벌금·보상 |
| [12-design-principles.md](12-design-principles.md) | **화면 설계 원칙** (2026-12 리디자인). 화면별 규칙보다 상위 |
| [13-design-references.md](13-design-references.md) | 참고 — 유사 디자인 원칙·토큰(Apple Activity Rings, DTCG 2025.10, 관련 스킬) |
| [14-persona-qa.md](14-persona-qa.md) | 페르소나 QA — 화면을 사람 눈 대신 페르소나로 검수 |
| [15-user-scenarios.md](15-user-scenarios.md) | 사용자 시나리오 U1~U6 (상세) |
| [16-web-audit.md](16-web-audit.md) | 웹 검수 자동화(정적·런타임)와 이슈 인벤토리 |
| [ssot.json](ssot.json) | **단일 진실(SSOT)** — 정책 값·문구 규칙·화면 목록. 검사기·Vale이 이 파일을 읽는다 |
| [scenarios.json](scenarios.json) | **시나리오 스펙**(기계용) — 단계·행동·기대 문구. `npm run map:dongbaek`(그림)과 `npm run scenarios:dongbaek`(화면·문자열 검사)가 이 파일을 읽는다 |
| [17-scenario-map.md](17-scenario-map.md) | **시나리오 맵**(자동 생성) — 시나리오별 흐름도(Mermaid)+단계 표. `scenarios.json`에서 다시 그린다 |

## 정해진 것

대회일은 2027년 3월 21일(일)로 확정합니다. 기록 마감은 대회일 + 7일, 2027년 3월 28일 24:00 KST입니다. 그 시각이 지나면 회원 수정은 잠급니다. 카페인상은 집계하되 공식 점수가 아니고, 데이터는 앱에서 나옵니다. 출석 일수 동점은 예외가 적은 사람이 위입니다. 감독 계정은 만들지 않고 운영진이 봅니다. 춘백 공개 읽기는 닫지 않습니다. 동백의 예외 사유는 새 컬렉션에서만 비공개입니다.

0주차는 둡니다. 출석 일수, 주간 미달, 시상에서는 뺍니다. 1주차가 시작되면 0주차 화면은 사라집니다. 날짜는 시즌 설정의 1일째에서 계산합니다.

1일째는 2026-12-21(월)로 확정했습니다 — 시범운영 주(0주차)가 12-14~12-20, 정식 오픈(1주차)이 12-21입니다. 이 값 하나만 바꾸면 0주차, 주차, 훈련일 수가 같이 바뀝니다. 대회 당일 2027-03-21에는 훈련 슬롯을 만들지 않고 D-day만 보여 줍니다. 출석은 워치와 별개입니다. 가민 연동은 주간 거리부터 엽니다. 자세한 기록은 [05-PRD.md](05-PRD.md)의 결정 기록입니다.

## 대회일

2027년 3월 21일(일), 2027 서울마라톤 겸 제97회 동아마라톤입니다. 집결 장소와 코스는 아직 "예정"이라는 안내가 있습니다. 날짜는 확정했고, 시작일만 남아 있습니다.

- [무브노트 정리](https://movenote.co.kr/marathon/2027-%EC%84%9C%EC%9A%B8%EB%A7%88%EB%9D%BC%ED%86%A4/)
- [에브리트레일 정리](https://www.everytrail.co.kr/marathon/seoul-marathon-2027)
- [생활스포츠타임, 공식 개요와 서울시 재검토](https://onstori.com/sportslife/blog/1)

## 우선순위를 정한 방법

1. 회원과 운영진이 그 일로 무엇을 끝내려 하는지 적습니다. Jobs-to-be-Done입니다. [Christensen 소개](https://www.christenseninstitute.org/jobs-to-be-done/), [Ulwick의 Outcome-Driven Innovation](https://jobs-to-be-done.com/outcome-driven-innovation-odi-is-jobs-to-be-done-theory-in-practice-c66d0b47b6d1).
2. 없으면 화가 나는 것, 더 좋을수록 만족이 느는 것, 있으면 반가운 것을 나눕니다. [Kano 모델](https://en.wikipedia.org/wiki/Kano_model). 원문은 Noriaki Kano 외, Attractive Quality and Must-Be Quality, 1984입니다.
3. 이번 시즌에 넣을지 적습니다. Must는 전체 노력의 60%를 넘기지 않습니다. [DSDM MoSCoW](https://www.agilebusiness.org/dsdm-project-framework/moscow-prioritisation.html).

문제 정의는 [Lenny Rachitsky의 1-pager](https://www.lennysnewsletter.com/p/my-favorite-templates-issue-37)와 [Atlassian PRD](https://www.atlassian.com/software/confluence/templates/product-requirements)를 따릅니다. 출시 문장과 자주 묻는 질문은 [Amazon Working Backwards PR/FAQ](https://workingbackwards.com/resources/working-backwards-pr-faq/)를 줄여 05번 앞에 둡니다.

## 읽기 순서

운영진은 05번 PRD의 결정 기록과 남은 질문부터 보면 됩니다. 개발은 01번으로 춘백을 상기한 뒤 02번 인수 조건을 봅니다.
