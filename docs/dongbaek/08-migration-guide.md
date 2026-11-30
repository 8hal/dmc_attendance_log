# 동백 출석부 — 이관 가이드

> 작성: 2026-11-30
> 저장소: https://github.com/8hal/dmc_attendance_log
> 기술스택: Firebase Cloud Functions (Node.js 22) + Firestore + GitHub Pages + Google Sheets API

---

## 1. 현재 아키텍처

```
사용자 (QR → GitHub Pages) ←→ Firebase Hosting
                         ↓
              Firebase Functions (asia-northeast3)
                         ↓
              Firestore ←→ Google Sheets (실시간 백업)
```

## 2. Firestore 컬렉션 일람

| 컬렉션 | 용도 | 크기 (추정) |
|---------|------|------------|
| `attendance` | 구 출석 (v1) | ~1,000건 |
| `members` | 회원 명단 | ~50건 |
| `race_results` | 대회 기록 | ~5,000건 |
| `race_events` | 대회 정보 | ~200건 |
| `scrape_jobs` | 스크래핑 작업 | ~500건 |
| `chunbaek_*` | 춘백 시즌3 데이터 | ~10개 컬렉션 |
| `dongbaek_*` | 동백 시즌 데이터 | ~8개 컬렉션 |

## 3. 데이터 내보내기

Firestore 데이터를 JSON으로 내보내는 스크립트가 `scripts/`에 있습니다:

```bash
# Firestore 전체 내보내기
npm run export:all

# 특정 컬렉션만
npm run export:collection dongbaek_participants
```

수동 내보내기는 Firebase Console → Firestore → 컬렉션 → `내보내기` (BigQuery 또는 JSON)

## 4. 주요 시크릿

Firebase Functions에서 사용 중인 환경변수/시크릿:

| 변수 | 설정 위치 | 용도 |
|------|----------|------|
| `DMC_OWNER_PW` | Firebase Functions 시크릿 | 운영진 최고권한 비밀번호 |
| `DMC_ADMIN_PW` | `.env` (기본값 dmc2008) | 운영진 비밀번호 (로컬 전용) |
| `GARMIN_CLIENT_ID` | Firebase Functions 시크릿 | Garmin Connect OAuth |
| `GARMIN_CLIENT_SECRET` | Firebase Functions 시크릿 | Garmin Connect OAuth |
| `GCLOUD_PROJECT` | Firebase Functions 자동 | 프로젝트 ID |

## 5. GitHub 저장소 구조

```
dmc_attendance_log/
├── dongbaek/            # 동백 PWA (HTML/CSS/JS)
│   ├── index.html       # 메인: 달력 + 출석 체크인 + 참가 신청
│   ├── my.html          # 회원 마이페이지
│   ├── admin.html       # 운영 대시보드
│   ├── app.js           # 출석 체크인 앱
│   ├── season.js        # 시즌 달력 엔진 (클라이언트)
│   ├── season-config.js # 시즌 설정 (day1, raceDate 등)
│   └── checkin.js       # 출석 검증 (클라이언트)
├── functions/
│   ├── index.js         # Firebase Functions 엔트리포인트
│   ├── lib/
│   │   ├── dongbaek-http.js  # 동백 API 핸들러 (17개 액션)
│   │   ├── garmin-http.js    # Garmin OAuth/Activity API
│   │   └── dongbaek/         # 동백 비즈니스 로직
│   │       ├── season.js     # 시즌 계산 (서버)
│   │       ├── checkin.js    # 출석 검증 (서버)
│   │       ├── pin.js        # PIN 해시/검증
│   │       ├── participant.js # 참가 관리
│   │       ├── exception.js  # 예외 시스템
│   │       ├── slot.js       # 훈련표
│   │       ├── record.js     # 대회 기록
│   │       ├── snapshot.js   # 마감 스냅샷
│   │       ├── fine.js       # 벌금 관리 (WIP)
│   │       └── season-config.js # 설정 (서버)
│   └── package.json
├── scripts/test/        # 테스트 (75개)
│   └── dongbaek-*.test.js
├── docs/dongbaek/       # 문서
│   ├── 01-chunbaek-timeline.md
│   ├── 02-must-have-features.md
│   ├── 05-PRD.md
│   └── 07-development-report.md  # ← 전체 개발 보고서
└── firestore.rules      # Firestore 보안 규칙
```

## 6. Firebase Functions 엔드포인트

| 엔드포인트 | URL | 설명 |
|-----------|-----|------|
| `/api/dongbaek` | `https://asia-northeast3-dmc-attendance.cloudfunctions.net/dongbaek` | 동백 API (17개 액션) |
| `/api/garmin` | `https://asia-northeast3-dmc-attendance.cloudfunctions.net/garmin` | Garmin 연동 OAuth |
| `/api/chunbaek` | (기존) | 춘백 API |
| `/api/attendance` | (기존) | 구 출석 API |

## 7. 동기화 시트

Google Sheets 실시간 백업:
- 출석 데이터 → Google Sheets (동기화 중)
- Sheets API 인증: Functions `process.env` 시크릿

## 8. 첫 배포/재배포

```bash
# Functions 배포
firebase deploy --only functions

# Firestore rules 배포
firebase deploy --only firestore

# 전체 배포
firebase deploy
```

## 9. HERMES 이관 시 고려사항

1. **데이터**: Firestore JSON export → HERMES DB 스키마 매핑
2. **API**: Functions → HERMES Cloud Functions/서버리스
3. **인증**: Firebase Auth → HERMES Auth 연동
4. **프론트엔드**: 정적 HTML → HERMES CDN 또는 동일 GitHub Pages
5. **봇**: Telegram Bot API는 동일 (HERMES로 엔드포인트만 변경)
6. **Garmin**: OAuth 리다이렉트 URL만 HERMES 주소로 변경
7. **시크릿**: GARMIN_CLIENT_ID/SECRET, DMC_OWNER_PW 등 이관

## 10. 테스트 현황

**총 75개 테스트 전면 통과 ✅** (2026-11-30 기준)

| 모듈 | 테스트 수 |
|------|----------|
| 시즌 달력 | 9 |
| 체크인 | 6 |
| PIN | 5 |
| 참가 | 13 |
| 예외 | 14 |
| 훈련표 | 7 |
| 대회 기록 | 14 |
| 마감 스냅샷 | 8 |
| **합계** | **75** |