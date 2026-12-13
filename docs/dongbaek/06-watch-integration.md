# 워치 연동

동백은 웹/PWA이고 서버는 Firebase입니다. 회원은 약 40명이고, 운영진 기준으로 약 95%가 Garmin, 나머지가 COROS입니다. 이 비율은 공개 통계가 아니라 운영진이 아는 구성입니다. 대회일은 2027-03-21이고, 1일째는 미결입니다.

연동은 선택입니다. 연결하지 않아도 출석 버튼으로 시즌을 끝낼 수 있어야 합니다. 워치 시간이 없다고 출석이 거절되면 안 됩니다.

하지 않는 것.

- 가민 웹사이트에 아이디와 비밀번호를 넣는 비공식 로그인 라이브러리.
- 화면을 긁어 활동을 가져오는 스크래핑.
- 선수 한도를 피하려고 개발자 앱을 여러 개로 쪼개는 것.
- Strava 클럽 활동 API. 2026-09-01에 클럽 활동, 클럽 회원, 클럽 관리자 엔드포인트가 제거됐습니다. [Strava API changelog](https://developers.strava.com/docs/changelog/).
- 한 선수의 Strava 원본으로 다른 회원에게 리더보드를 보여 주는 것. 약관은 그 데이터를 그 선수에게만 표시하라고 하고, 클럽 기능을 다시 만드는 심사는 거절되기 쉽다는 개발자 포럼 답이 있습니다. [API Agreement, 2026-06-01](https://www.strava.com/legal/api), [클럽 80명 사례, 2026-09-02](https://communityhub.strava.com/developers-api-7/clarification-needed-how-to-handle-api-access-for-a-club-with-80-athletes-after-removal-of-club-endpoints-13895).

리더보드와 주간 거리는, 회원이 동백에 확정한 출석·기록으로만 계산합니다. Strava나 Garmin의 원본 피드를 다른 회원에게 뿌리지 않습니다.

## 서비스별 현황

확인 시점은 2026-11-28입니다. 심사와 요금은 바뀔 수 있습니다.

### Garmin

2026-10-21에 Connect Developer Program이 다시 열렸습니다. 그 전 약 7개월은 신규 신청이 닫혀 있었습니다. 등급은 Personal, Starter, Enterprise입니다. [DC Rainmaker, 2026-10-21](https://www.dcrainmaker.com/2026/10/garmin-connect-api-revamps-connect-developer.html), [공식 개요](https://developer.garmin.com/gc-developer-program/).

Personal은 본인 데이터용입니다. 동백처럼 여러 회원을 받는 앱에는 쓰지 않습니다.

Starter는 조직이 신청합니다. Activity API로 JSON 요약과 FIT를 받고, 전달은 Push만입니다. 과거 데이터 백필은 없습니다. 연결 이후에 올라온 활동만 옵니다. 공식 페이지의 연결 수 한도는 "Limited"입니다. DC Rainmaker는 Starter를 1,000명까지 무료로 정리합니다. 그 숫자는 공식 고시가 아닙니다. Health API도 열려 있지만 동백은 신청하지 않습니다. 심박, 수면, 스트레스는 출석에 필요 없습니다.

Enterprise는 백필, Ping/Pull, 1,000명 초과, 기술 지원이 있고 요금이 있습니다. 40명에는 필요 없습니다.

2026-11-29, Garmin Connect Developer 앱 `dongbaek`이 Starter로 승인되었습니다. 제품은 Activity API만입니다. OAuth2 리다이렉트는 `https://dmc-attendance.web.app/dongbaek/garmin/callback` 입니다. Client ID와 Secret은 저장소에 적지 않습니다. GitHub 저장소 시크릿 `GARMIN_CLIENT_ID`, `GARMIN_CLIENT_SECRET`으로 두고, 워크플로가 동백 함수의 Cloud Run 환경변수로 넣습니다(값이 없으면 화면은 "아직 준비되지 않았어요"로 멈추고 Garmin으로 보내지 않습니다). 1단계(주차 링·출석)에는 이 호출을 넣지 않습니다. 주간 거리는 그 다음입니다.

OAuth2는 **PKCE**입니다(공식 OAuth2 PKCE 규격). authorize는 `GET https://connect.garmin.com/oauth2Confirm`에 `response_type=code`·`client_id`·`code_challenge`·`code_challenge_method=S256`·`redirect_uri`·`state`를 붙입니다. token은 `POST https://connectapi.garmin.com/di-oauth2-service/oauth/token`에 `client_secret`과 `code_verifier`로 교환합니다. 사용자 ID는 `GET https://apis.garmin.com/wellness-api/rest/user/id`에서 읽어 연결 매칭의 키로 씁니다. `code_verifier`는 서버(Firestore `dongbaek_garmin_pkce`)에 state로 묶어 두었다가 콜백에서 씁니다. (예전 코드가 쓰던 `connect.garmin.com/oauth/authorize`·`/oauth/token`은 없는 경로라 "사용할 수 없는 페이지"가 났습니다 — 2026-12-13 교체.)

신청에는 공개 웹사이트와 개인정보 처리방침 URL이 필요합니다. 백필이 없으므로, 연결 전 활동은 API로 못 채웁니다. Health API는 신청하지 않습니다.

FIT를 직접 받는 공식 SDK는 `@garmin/fitsdk`입니다. [garmin/fit-javascript-sdk](https://github.com/garmin/fit-javascript-sdk). API 키 없이 동작합니다.

### COROS

파트너 API는 있습니다. 조건은 사용자 기반이 있는 플랫폼, 등록된 회사, 기술 담당자, 보안과 개인정보 준수, API 이용 약관 동의입니다. 통과하면 다수 사용자 OAuth, 약 5분 안의 운동 요약 웹훅, 양방향 활동 동기화, FIT 다운로드를 받습니다. 운동 목록 조회는 한 번에 최대 30일, 과거는 최대 3개월입니다. 호출 한도는 분당 1,000회입니다. 요금과 심사 기간은 페이지에 없습니다. [Partner API Access, 2026-09-03 갱신](https://support.coros.com/hc/en-us/articles/53181766856724-Partner-API-Access). 신청은 api@coros.com과 신청서입니다.

40명 동호회가 "사용자 기반이 있는 플랫폼"으로 통과할지는 알 수 없습니다. 거절되어도 시즌은 열립니다.

그 아래 단계는 MCP입니다. 사용자마다 OAuth이고 신청이 없습니다. 웹훅이 없고, 활동의 양방향 동기화도 없습니다. 클럽 서버가 40명을 밀어 받는 구조로는 부족합니다. [Build on COROS MCP](https://support.coros.com/hc/en-us/articles/53181619102996-Build-on-COROS-MCP).

API 없이 Training Hub에서 활동을 FIT로 내보낼 수 있습니다. COROS에서 Strava로 보내는 사용자 설정도 있습니다. 그것은 우리 API가 아닙니다.

### Strava

새 앱은 연결 1명에서 시작합니다. 설정에서 10명까지 올리고, 그 위는 심사입니다. [한도 문서](https://developers.strava.com/docs/rate-limits/). 2026-06-01 이후 Standard 개발자는 Strava 구독이 API 조건이 될 수 있습니다. [개발자 프로그램 안내](https://communityhub.strava.com/insider-journal-9/an-update-to-our-developer-program-13428). 한 선수의 데이터는 그 선수에게만 표시합니다. [API Agreement](https://www.strava.com/legal/api).

동백 회원 구성이 가민 95%, COROS 나머지라면 Strava는 주 경로가 아닙니다. 가민이나 COROS에서 Strava로 자동 전송을 켠 사람의 보조 경로로만 둡니다. 우선순위는 낮습니다.

## 비교

| | FIT/GPX 업로드 | Garmin Starter | COROS 파트너 API | Strava |
|---|---|---|---|---|
| 누구 | 모든 워치 | 가민 약 95% | COROS 소수 | 동기화를 켠 사람 |
| 승인 | 없음 | Starter 앱 `dongbaek` 승인. Activity API만 | 플랫폼·회사 심사. 통과 불명 | 10명 넘으면 심사. 클럽 통계 목적에 거절 사례 |
| 과거 데이터 | 회원이 가진 파일 | 없음. 연결 이후 Push만 | 조회는 최대 3개월, 한 번에 30일 | 활동 조회로 가능하나 한도 안에서 |
| 출석에 쓰는 법 | 회원이 올리거나, 받은 FIT에서 날짜를 읽음 | 연결 이후 자동 수신 | 통과하면 웹훅, 아니면 FIT | 개인 OAuth. 후순위 |
| 다른 회원에게 원본 표시 | 확정된 동백 기록만 | 확정된 동백 기록만 | 같음 | 원본 표시 금지에 걸림 |

네 경로 모두 출석 버튼을 대체하지 않습니다. 활동이 없어도 출석할 수 있습니다.

워치의 경과 시간은 대회 넷타임이 아닙니다. 2027-03-21 활동은 기록 후보만 되고, 회원이 확정해야 목표 달성이나 PB에 들어갑니다. 확정은 2027-03-28 24:00 KST와 수정 로그를 탑니다.

## 권고

워치 활동과 출석은 다른 기록입니다. 출석은 회원이 누른 것만 셉니다. COROS 회원은 가민 자동 수신에 들어오지 않고, 활동의 장소와 시각이 그날 훈련과 같은지도 불확실합니다. 그래서 워치로 출석을 만들지 않습니다.

1. 공통 입구는 FIT와 GPX 업로드입니다. FIT는 `@garmin/fitsdk`로 읽고, 시각, 종목, 거리, 경과 시간만 남깁니다. GPX도 같은 요약만 남깁니다. 좌표와 트랙은 파싱 직후 버립니다. 가민, COROS, 다른 워치가 이 입구를 씁니다. 올린 파일은 주간 거리의 후보이지 출석이 아닙니다.

2. 가민 연동은 주간 거리부터 엽니다. Starter 앱 `dongbaek`은 승인되었습니다. Activity API만 쓰고, 키는 `GARMIN_CLIENT_ID`와 `GARMIN_CLIENT_SECRET`입니다. 1단계에는 연결 코드를 넣지 않습니다. 백필이 없으므로 Push는 1일째 전에 살아 있어야 합니다. Health API는 신청하지 않습니다. 받은 활동의 거리만 그 회원에게 보여 줍니다. 팀 주간 거리와 리더보드는 동백에 확정 저장된 기록으로만 계산합니다.

3. 출석을 워치로 바꿀지는 나중 실험입니다. 소수 회원 파일럿으로 하고, 본 시즌 출석 규칙을 바꾸지 않습니다. 성공은 다음을 모두 만족할 때입니다. 파일럿 회원의 훈련일 중, 워치 활동이 있는 날과 출석 버튼이 눌린 날이 90% 이상 같고, 활동이 없는데 출석으로 들어간 날이 0이며, COROS 회원의 출석 방법이 파일럿 전후 같습니다. 맞지 않는 이유는 장소와 시각입니다. 활동이 그날 훈련 장소와 시간대에 있었는지 워치 요약만으로 단정하지 못합니다. 파일럿은 이 질문을 남기고, 거리와 시각만으로 출석을 대체하지 않습니다. 실패하면 주간 거리 기능만 남깁니다.

4. COROS 파트너 API는 신청합니다. 전제는 신청 주체, 기술 담당자, 공개 웹사이트, 개인정보 처리방침입니다. 가민 Starter와 같은 시기에 넣습니다. 심사 기간은 공개되어 있지 않으므로 1일째를 기다리지 않습니다. 늦거나 거절되면 FIT 업로드가 대안입니다. MCP만으로 클럽 푸시를 만들지 않습니다.

5. Strava는 선택이고 후순위입니다. 클럽 활동 API는 없습니다. Strava 원본으로 다른 회원에게 거리나 순위를 보여 주지 않습니다.

## 시계 없는 회원 — 수동 거리 (2026-12 확정)

가민 시계가 없는 회원(약 5% — 애플워치·COROS·무시계)도 주간 거리 목표를 쓸 수 있게 **수동 입력**을 연다. 거리는 여전히 출석 점수와 분리된다.

- **입력 경로는 배타적이다.** 가민 **미연동이면 수동 입력만** 신뢰한다('그 날' 시트의 "이 날 거리"에 km·시간을 직접 기록). 가민 **연동이면 가민 데이터만** 신뢰하고 수동 입력 UI는 숨긴다(연동 전 수동분은 표시하지 않는다).
- **공개 기본값이 다르다.** 수동 거리는 **기본 공개**(팀 탭에 표시) — 회원이 직접 적은 값이라. 가민 거리는 **기본 비공개**, 동의(opt-in) 시에만 팀에 공개한다(가민 약관·동의, 06 §개인정보).
- **사진은 선택.** 사진이 있으면 OCR(Google Gemini — 일달천금과 같은 키)로 km·시간을 채운다. 실패·미첨부면 수동 입력 그대로.
- **가입 화면에서 주간 목표(km)를 계속 묻는다**(2026-12 번복 — 수동 거리 입력이 생겨 시계 없는 회원도 채울 수 있는 값이 됐다). 거리 화면에서 언제든 바꾼다.
- 미연동 홈 히어로는 마일리지 링을 그리지 않고 **출석 링만(1겹)** 둔다 — 빈 트랙을 남기지 않는다.

## 개인정보

저장하는 것. 연결 서비스, 외부 사용자 ID, 토큰, 활동 ID, 시작 시각, 종목, 거리, 이동 시간, 경과 시간, 그 활동이 출석이나 기록 후보가 됐는지.

저장하지 않는 것. 경로, 좌표, 지도, 사진, 심박, 수면, 스트레스, 체중, 다른 선수의 피드.

동의는 출석부 가입과 분리하고, 미리 체크하지 않습니다. 해제하면 토큰과 가져온 활동 요약을 지웁니다. 이미 확정한 출석과 대회 기록은 동백 기록으로 남고, 외부 활동 ID는 지웁니다.

## 1일째 전 할 일

1. 동백을 설명하는 공개 웹페이지.
2. 그 페이지에 연결된 개인정보 처리방침. 받는 항목, 버리는 항목, 해제 방법을 적습니다. Garmin과 COROS 신청이 이 주소를 요구합니다.
3. Garmin Starter 앱 `dongbaek`은 승인되었습니다. 주간 거리 구현 때 Functions secret으로 키를 읽습니다. 백필이 없으므로 Push는 1일째 전에 살아 있어야 합니다.
4. 같은 시기에 COROS 파트너 API 신청. api@coros.com과 신청서에 주체, 기술 담당자, OAuth 리다이렉트, 처리방침을 넣습니다. 늦거나 거절되면 FIT가 대안입니다.

출석 버튼은 이 승인과 무관하게 1일째에 엽니다. FIT 업로드도 승인을 기다리지 않습니다.
