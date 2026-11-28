# Garmin·Strava 연동 검토

동백은 웹/PWA이고 서버는 Firebase입니다. 회원은 약 40명입니다. 대회일은 2027-03-21이고, 1일째는 아직 미결입니다. 이 문서는 워치 연동을 넣을지 비교합니다. 연동은 선택이 되어야 하고, 출석의 조건이 되면 안 됩니다.

## 지금 API가 허용하는 것

확인 시점은 2026-11-28입니다. 심사 기준과 요금은 바뀔 수 있습니다.

### Strava

인증은 OAuth 2입니다. 사용자는 Strava 화면에서 범위를 켜거나 끌 수 있으므로, 받은 범위를 저장 뒤에 다시 확인해야 합니다. 활동 웹훅에는 `activity:read`가 필요합니다. `activity:read`는 전체 공개·팔로워 공개 활동만 읽고, 프라이버시 존은 빠집니다. `activity:read_all`은 나만 보기 활동과 프라이버시 존까지 읽습니다. [인증 문서](https://developers.strava.com/docs/authentication/).

웹훅은 앱당 구독 하나이고, 활동 생성·삭제·일부 수정 때 POST가 옵니다. 2초 안에 HTTP 200을 돌려야 하며, 본문 처리는 그 뒤에서 합니다. 상세는 그때 다시 조회합니다. [웹훅 문서](https://developers.strava.com/docs/webhooks/).

호출 한도는 앱 단위입니다. 기본은 15분 200회, 하루 2,000회이고, 업로드가 아닌 읽기는 15분 100회, 하루 1,000회입니다. 하루 한도는 UTC 자정에 리셋됩니다. [한도 문서](https://developers.strava.com/docs/rate-limits/).

새 앱의 연결 가능 선수는 1명입니다. Single Player Mode입니다. 설정 화면에서 직접 10명까지 올릴 수 있습니다. 10명을 넘기면 심사가 끝날 때까지 추가 연결이 안 됩니다. 동백 40명은 이 심사를 통과해야 합니다. [같은 한도 문서의 Athlete Capacity](https://developers.strava.com/docs/rate-limits/).

2026-06-01부터 적용되는 개발자 프로그램에서, Standard 등급은 10명까지 자가 승격이 되고 그 이상은 Extended 심사입니다. 같은 안내에는 Standard 개발자의 API 사용에 Strava 구독이 필요하다고 적혀 있습니다. 제3자 중개 플랫폼으로 데이터를 넘기는 방식은 막습니다. [개발자 프로그램 안내, 2026-06-01](https://communityhub.strava.com/insider-journal-9/an-update-to-our-developer-program-13428).

약관 요지입니다. 한 선수의 Strava 데이터는 그 선수에게만 보여야 합니다. 다른 선수의 데이터는 Strava에서 공개여도 우리 앱에서 다른 회원에게 보여 주면 안 됩니다. 접근은 권리가 아니라 언제든 끊길 수 있는 허가입니다. [API Agreement, 2026-06-01](https://www.strava.com/legal/api). 공개된 API 호출 요금표는 없습니다. 개발자 계정 구독이 조건이 될 수 있고, 40명 확장 심사의 승인 여부는 별도입니다.

### Garmin

Garmin Connect Developer Program은 본인 데이터용과 조직용으로 나뉩니다. 본인만 쓰려면 Personal입니다. 조직을 위한 Starter는 신청 뒤 승인되어야 포털이 열리고, Activity API와 Health API를 포함합니다. 전달은 Push만이고, 과거 데이터는 포함되지 않으며, 연결 수 한도는 페이지에 "Limited"로만 나옵니다. Enterprise는 Push 또는 Ping/Pull, 연결 시점의 과거 데이터, 별도 상업 조건입니다. [공식 개요](https://developer.garmin.com/gc-developer-program/), [포털의 Starter 설명](https://developerportal.garmin.com/developer-programs/connect-developer-api).

2026-10 보도는 2026-03부터 신규 신청이 닫혔다가 등급을 나눠 다시 열렸다고 합니다. Starter 신청서는 사업체·단체가 소유한 앱을 전제로 하고, 개인정보 처리방침, 사업 모델, 12개월 연결 수를 묻습니다. 본인 데이터만 원하는 사람은 Personal로 안내됩니다. 공식 페이지는 Starter 가격을 적지 않습니다. 같은 보도는 Starter가 1,000명까지 무료라는 DC Rainmaker 정리를 전하고, Enterprise는 진입 비용과 월간 활성 사용자 요금이 있다고 전합니다. 이 요금은 공식 고시가 아닙니다. [Garmin Rumors, 2026-10-21](https://garminrumors.com/garmin-connect-developer-program-personal-starter-enterprise/).

예전 계약서 견본은 라이선스 fee가 없다고 하면서도, 나중에 요금을 매길 권리와 한도 초과 요금을 남겨 둡니다. 승인 거부와 키 회수도 Garmin 재량입니다. [계약 견본 PDF](https://developerportal.garmin.com/sites/default/files/Garmin%20Connect%20Developer%20Program%20Agreement.pdf).

Health API는 심박, 수면, 스트레스 같은 종일 건강 값입니다. 동백의 출석·거리·기록에는 필요 없습니다. [Health API](https://developer.garmin.com/gc-developer-program/enterprise/health-api/).

가민 워치 사용자는 가민 커넥트에서 Strava로 자동 전송을 켤 수 있습니다. 이것은 우리 API가 아니라 사용자 설정입니다. FIT 파일을 직접 받는 방법도 API 없이 됩니다.

### 한국 러너 비율

동마클 40명의 가민·Strava 비율은 조사된 숫자가 없습니다. 국내 앱 전체 월간 이용자로는, 2024년 8월 닐슨 코리안클릭 기준 나이키 런 클럽 128만, Strava 65만, Runday 32만이라는 기사가 있습니다. Garmin Connect 이용자 수는 그 기사에 없습니다. [반론보도닷컴, 2024-09-13](https://www.banronbodo.com/news/articleView.html?idxno=23292).

Running USA 2025 설문은 미국·글로벌 응답입니다. 최근 12개월 앱으로 Strava 58.3%, Garmin Connect 53.4%이고 중복 선택이 됩니다. 한국 비율로 쓰면 안 됩니다. [SGB, 2025-09-23](https://sgbonline.com/exec-running-usas-survey-finds-hoka-lululemon-garmin-gaining-favor-with-runners/).

가민 코리아의 2024 커넥트 보고서는 국내 가민 사용자의 종목 증감이지, 러너 중 가민 점유율이 아닙니다. [가민 보도자료, 2025-02-17](https://www.garmin.com/ko-KR/newsroom/press-release/news-2025-feb-garmin-connect-data-report/).

그래서 40명에게 묻기 전에는 어느 쪽을 먼저 연결할지 숫자로 정할 수 없습니다.

## 쓰고 싶은 일

세 가지입니다. 셋 다 선택입니다. 연결하지 않은 회원은 지금처럼 출석 버튼과 직접 입력으로 시즌을 끝낼 수 있어야 합니다.

1. 출석 보조. 훈련일 날짜에 달리기 활동이 있으면 그 날 출석으로 제안하거나, 회원이 켠 경우에만 출석으로 넣습니다.
2. 대회 기록 보조. 2027-03-21 활동을 완주 시간 후보로 가져옵니다.
3. 주간 거리. 춘백에서 미룬 월 마일리지의 축소입니다. 출석 점수와 분리하고, 본인만 봅니다. 근거는 `_docs/superpowers/specs/2026-08-24-chunbaek-mileage-defer-design.md`입니다. 출석 슬롯에 km를 넣지 않는다는 그 결정은 유지합니다.

주의. 워치의 경과 시간은 대회 넷타임이 아닙니다. 칩 타임이 아니면 목표 달성·PB 단축에 바로 넣지 않습니다. 후보를 보여 주고 회원이 확정합니다. 확정은 기록 마감 2027-03-28 24:00 KST와 수정 로그를 탑니다.

## 비교

| | A. 연동 없음 | B. Strava만 | C. Garmin과 Strava | D. 링크 또는 FIT |
|---|---|---|---|---|
| 하는 일 | 출석 버튼, 기록 직접 입력, 선택 OCR | 활동으로 출석 보조, 거리, 대회 후보 | B에 가민 직접 수신을 추가 | 회원이 링크를 붙이거나 FIT를 올림 |
| 40명 가능성 | 바로 가능 | 10명 초과 심사 전엔 불가 | Strava 심사 + Garmin 조직 승인 | 바로 가능 |
| 승인 위험 | 없음 | 높음. 거절되면 1명 또는 10명에서 멈춤 | 더 높음. 동호회 앱이 사업 신청으로 통과할지 불명 | 없음 |
| 만드는 양 | 이미 있는 출석·OCR | OAuth, 토큰, 웹훅, 활동 필터, 연결 해제 | B에 Push 수신과 두 번째 동의 | 파일 파서 또는 링크의 공개 요약 |
| 회원 부담 | 출석을 직접 누름 | Strava 계정, 공개 범위, 연결 | 가민 계정까지 | 파일을 내보내거나 동기화를 켬 |
| 개인정보 | 우리가 경로를 안 받음 | 범위에 따라 위치·비공개 활동이 넘어올 수 있음 | Health API까지 가면 심박·수면 | FIT 안에 GPS가 있음. 버리면 됨 |
| 출석 필수 여부 | 필수 절차가 버튼뿐 | 연결은 거부 가능해야 함 | 같음 | 같음 |

A는 시즌을 여는 기본입니다. B는 심사가 통과한 뒤에만 출석 보조가 됩니다. C는 40명 동호회에 비해 승인과 건강 데이터 범위가 큽니다. D는 심사 없이 거리와 대회 후보를 받을 수 있습니다.

Strava 제약 두 가지가 설계를 바꿉니다.

- 다른 회원의 Strava 거리를 팀 화면에 보여줄 수 없습니다. 주간 거리는 본인 화면만입니다.
- 나만 보기 활동은 `activity:read`로 안 들어옵니다. 출석을 자동으로 채우려면 `activity:read_all`이 필요하고, 그러면 프라이버시 존이 응답에 있을 수 있습니다. 저장 전에 위도, 경도, 경로, 지도를 버립니다. 범위를 넓히는 대신 저장은 줄입니다.

Garmin Starter는 과거 활동을 주지 않습니다. 연결 이후의 Push만 옵니다. 시즌 중간에 연결한 사람의 이전 출석을 워치로 메울 수 없습니다. 그 날은 출석 버튼이 있어야 합니다.

## 권고

1단계는 A를 유지합니다. 출석 버튼과 기록 직접 입력, 선택 OCR로 시즌을 엽니다. 연동 신청이 끝나기 전이라도 1일째는 열 수 있습니다.

2단계는 D를 선택 기능으로 넣습니다. FIT를 올리면 시각, 종목, 거리, 경과 시간만 남기고 GPS는 파싱 직후 버립니다. 대회일 활동은 넷타임 후보로만 보여 줍니다. 주간 거리는 본인에게만 보여 주고 출석 점수와 더하지 않습니다.

3단계는 회원에게 Strava와 가민 사용 여부를 물은 뒤에 Strava 확장 심사를 냅니다. 40명이 연결되려면 10명 한도를 넘기는 심사가 먼저입니다. 통과하면 웹훅으로 활동을 받고, 기본은 "이 활동으로 출석할까요" 확인입니다. 회원이 자동 반영을 켠 경우에만 그 날 출석을 넣습니다. 끈 사람은 버튼만 씁니다. 연결 해제 시 토큰과 가져온 활동 요약을 지웁니다. 이미 확정한 출석과 대회 기록은 출석부 기록으로 남기되, Strava 활동 ID는 지웁니다.

4단계, Garmin 직접 연동은 하지 않는 것을 기본으로 합니다. 가민 사용자는 가민에서 Strava로 자동 전송을 켜거나 FIT를 올립니다. Strava 심사가 거절되고, 설문에서 가민만 쓰는 사람이 출석 버튼만으로는 부족하다고 나올 때만 Starter 신청을 다시 검토합니다. Health API는 신청하지 않습니다.

이 순서는 카노의 기본과 매력을 나눈 것입니다. 출석 버튼은 기본이고, 자동 채움은 매력입니다. [Kano 모델](https://en.wikipedia.org/wiki/Kano_model). 자동 채움을 Must로 올리면 심사 거절이 시즌 오픈을 막습니다.

## 개인정보

저장하는 것.

- 연결한 서비스 이름, 외부 사용자 ID, 토큰
- 활동 ID, 시작 시각, 종목, 거리, 이동 시간, 경과 시간
- 그 활동으로 출석 또는 기록 후보를 만들었는지

저장하지 않는 것.

- 위도, 경도, 경로, 폴리라인, 지도 타일, 사진
- 심박, 수면, 스트레스, 체중
- 다른 선수 피드, 세그먼트 순위, 클럽 명단

동의는 출석부 가입과 분리합니다. 연결 화면에 무엇을 읽고 무엇을 버리는지 적고, 체크되지 않은 선택으로 받습니다. 해제는 설정에 두고, 토큰 폐기와 활동 요약 삭제를 같이 합니다. 목적 밖 분석이나 모델 학습에 쓰지 않습니다. Strava 데이터는 그 회원 화면에만 표시합니다. [API Agreement](https://www.strava.com/legal/api).

건강에 가까운 값은 받지 않는 쪽이 범위가 작습니다. [Open Sports Data Alliance](https://opensportsdata.org/checklists/privacy-policy/).

## 정해야 하는 것

1. 시즌 전에 40명에게 Strava·가민·둘 다·없음만 물을지.
2. 출석 자동 반영을 기본 끄기(확인 버튼)로 둘지. 이 문서의 권고는 기본 끄기입니다.
3. `activity:read`만 쓸지, 나만 보기 활동을 위해 `activity:read_all`을 쓰고 좌표를 버릴지.
4. Garmin Starter를 신청하지 않는 권고를 받아들일지.
5. 주간 거리를 동백 1일째에 넣을지, Strava 심사 뒤로 미룰지. 출석 오픈의 조건으로는 두지 않습니다.
