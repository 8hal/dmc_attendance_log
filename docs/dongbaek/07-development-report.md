# 동백 출석부 — 개발 완료 보고서

> 작성: 2026-11-29 23:30 KST
> 저장소: https://github.com/8hal/dmc_attendance_log
> 프로젝트: 2027 서울마라톤(제97회 동아마라톤)을 향한 시즌 출석부

> ⚠ **이 문서는 2026-11-29 시점 스냅샷이다.** 화면 이름·테스트 수(75개)·브랜치 상태는 이후 바뀌었다(예: '시즌 달력' → **주차 링**, 탭 5개 → **4개**, 테스트 **141개**, 1일째 확정). **현재 상태는 [09-ia-and-scenarios.md](09-ia-and-scenarios.md)·[10-states-and-flows.md](10-states-and-flows.md)를 본다.**

---

## 1. 개발 범위

동백 출석부의 Must-have 8개 기능을 전면 구현했다. 1~2단계는 기배포 상태였고, 3~7단계를 신규 개발했다.

| # | 기능 | 구현 | 브랜치 |
|---|------|------|--------|
| 1 | 시즌 문서 하나 (설정에서 날짜 계산) | ✅ 기배포 | `main` |
| 2 | 오늘 출석과 주간 3점 (PIN 체크인) | ✅ 기배포 | `main` |
| 3 | **훈련표 (슬롯 CRUD, 휴무일, 제목)** | ✅ 신규 | `feat/dongbaek-slots` |
| 4 | **참가와 합류일·이탈일** | ✅ 신규 | `feat/dongbaek-participant` |
| 5 | **예외 종류와 비공개 사유** | ✅ 신규 | `feat/dongbaek-participant` |
| 6 | **대회 기록 상태와 마감 잠금** | ✅ 신규 | `feat/dongbaek-remaining` |
| 7 | **마감 스냅샷과 CSV 내보내기** | ✅ 신규 | `feat/dongbaek-remaining` |
| 8 | **운영 그리드와 회원 검색** | ✅ 신규 | `feat/dongbaek-admin-dashboard` |

---

## 2. 아키텍처

### Firestore 컬렉션

| 컬렉션 | 용도 | 접근 |
|---------|------|------|
| `dongbaek_attendance` | 출석 기록 | Functions 전용 |
| `dongbaek_pins` | PIN 해시 | Functions 전용 |
| `dongbaek_participants` | 참가자 명단 (합류일·이탈일) | 읽기: 전체 |
| `dongbaek_exceptions` | 예외 신청 (종류, 사유 비공개) | Functions 전용 |
| `dongbaek_slots` | 훈련표 (휴무일, 제목) | 읽기: 전체 |
| `dongbaek_records` | 대회 기록 (완주/DNF/DNS) | Functions 전용 |
| `dongbaek_snapshots` | 마감 스냅샷 | 읽기: 전체 |

### API 엔드포인트 (`/api/dongbaek`)

| 액션 | 메서드 | 설명 |
|------|--------|------|
| `check-in` | POST | PIN 검증 후 출석 저장 |
| `set-pin` | POST | PIN 최초 설정 (솔트+해시) |
| `summary` | GET | 출석 요약 |
| `list-participants` | GET | 참가자 목록 |
| `add-participant` | POST | 참가자 추가 (admin) |
| `remove-participant` | POST | 참가 제외/이탈 (admin) |
| `my-status` | GET | 본인 참가 상태 |
| `submit-exception` | POST | 예외 신청 |
| `list-exceptions` | GET | 예외 목록 |
| `list-slots` | GET | 슬롯 목록 (날짜 필터) |
| `update-slot` | POST | 슬롯 수정 (admin) |
| `bulk-slots` | POST | 슬롯 일괄 수정 (admin) |
| `save-record` | POST | 대회 기록 저장 |
| `list-records` | GET | 기록 목록 |
| `records-status` | GET | 기록 현황 (admin) |
| `snapshot` | POST | 마감 스냅샷 생성/CSV (admin) |
| `get-snapshot` | GET | 저장된 스냅샷 조회 |

### 웹 페이지

| 페이지 | 경로 | 용도 |
|--------|------|------|
| 홈 | `/dongbaek/index.html` | 오늘 출석 체크인, 이번 주 점수 |
| 내 기록 | `/dongbaek/my.html` | 개인 출석 요약, 예외 신청, 주간 현황 |
| 운영 | `/dongbaek/admin.html` | 대시보드, 참가자·출석·예외·훈련표 관리 |

---

## 3. 테스트 결과

**전체 75개 테스트 전면 통과 ✅**

| 모듈 | 파일 | 테스트 수 |
|------|------|----------|
| 시즌(주차 링) | `dongbaek-season.test.js` | 9 |
| 체크인 | `dongbaek-checkin.test.js` | 6 |
| PIN | `dongbaek-pin.test.js` | 5 |
| **참가 관리** | **`dongbaek-participant.test.js`** | **13** |
| **예외 시스템** | **`dongbaek-exception.test.js`** | **14** |
| **훈련표** | **`dongbaek-slot.test.js`** | **7** |
| **대회 기록** | **`dongbaek-record.test.js`** | **14** |
| **마감 스냅샷** | **`dongbaek-snapshot.test.js`** | **8** |

실행: `node --test scripts/test/dongbaek-*.test.js`

---

## 4. 브랜치

| 브랜치 | 상태 | 포함 기능 |
|--------|------|-----------|
| `main` | 배포 완료 | 홈·출석, 주차 링 |
| `feat/dongbaek-participant` | 푸시 완료 | 참가 관리, 예외 시스템 |
| `feat/dongbaek-admin-dashboard` | 푸시 완료 | 운영 대시보드, 마이페이지 |
| `feat/dongbaek-slots` | 푸시 완료 | 훈련표/슬롯 관리 |
| `feat/dongbaek-remaining` | **푸시 완료** | 대회 기록, 마감 스냅샷 |

다음 명령으로 PR 생성 가능:
```bash
# 전체 PR (참가+예외)
gh pr create --base main --head feat/dongbaek-participant --title "동백 참가 관리 및 예외 시스템"

# 대시보드 PR
gh pr create --base main --head feat/dongbaek-admin-dashboard --title "동백 운영 대시보드 및 마이페이지"

# 슬롯 PR
gh pr create --base main --head feat/dongbaek-slots --title "동백 훈련표 관리"

# 기록+스냅샷 PR
gh pr create --base main --head feat/dongbaek-remaining --title "동백 대회 기록 및 마감 스냅샷"
```

---

## 5. 시즌 설정 현황 (`dongbaek/season-config.js`)

| 항목 | 값 | 상태 |
|------|-----|------|
| 시즌 ID | `dongbaek-2027` | 확정 |
| 1일째 | `2026-12-21` | 확정 |
| 대회일 | `2027-03-21` | 확정 |
| 주간 목표 | 3점 | 확정 |
| 기록 마감 | `2027-03-28 24:00 KST` | 확정 |
| 상태 | `open` | 확정 |

---

## 6. 남은 과제

동백 PRD 기반 Must-have는 전부 구현했으나, 시즌을 열기 전에 다음이 필요하다:

1. **1일째 확정** — `season-config.js`의 `day1`을 실제 날짜로 변경
2. **시즌 오픈** — `status`를 `"preparing"`에서 `"open"`으로 변경 (출석 허용)
3. **배포** — Functions + Firestore Rules + Hosting 전체 배포
4. **워치 연동** — Garmin Activity API (PRD 문서만 있고 미구현)
5. **춘백 외 BIB/대회 기록 시스템** — P2/P3 백로그 (기존 시스템 유지보수)

---

*이 문서는 2026-11-29 23:30 KST에 자동 생성됐다. 자세한 코드는 저장소를 참고.*