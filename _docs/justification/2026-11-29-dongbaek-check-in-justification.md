# dongbaek check-in 추가 필요성

## 기존 API

- `attendance` — 동마클 정기 러닝 출석. 시즌 100일 모델이 아니다.
- `chunbaek` — 춘백 시즌 출석. `chunbaekS3` 필드와 공개 읽기를 동백에 복사하지 않는다.

## 신규 API

- `GET/POST /api/dongbaek?action=summary|check-in`
- 용도: 동백 훈련일 출석 1점과 이번 주 점수
- 호출처: `dongbaek/index.html`

## 기존 API로 대체하지 않는 이유

동백 날짜는 `dongbaek/season-config.js` 한 곳에서만 계산한다. 춘백 API는 그 설정을 읽지 않고, 출석 문서를 공개 읽기로 연다. 동백 출석 문서에는 예외 사유를 넣지 않고 클라이언트 읽기를 막는다.

## 결정

사용자 요청(남은 단계 구현)으로 추가한다. 가민 연동은 이 API에 넣지 않는다.
