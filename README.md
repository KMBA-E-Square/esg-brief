# KMBA E-SQUARE · ESG Issue Brief

> **운영 상태 (2026-12-31): 자동 수집 예약 일시 중단 / 공개 승인제 적용**
>
> 첫 수집에서 제목만 있는 미검수 자료가 대량 유입되어 공개 품질을 보장하기 어려웠습니다.
> GitHub Actions `schedule` 트리거를 제거했으며, 수동 `workflow_dispatch`도 수집 기본값이 `false`입니다.
> **자동 재활성화는 수집 필터·출처 확인·한국어 요약 검증 이후에만** 진행하세요.
> 2026-12-31 발견한 원시 자료는 `data/archive/`에 보존되나 공개 `data/catalog.json`에는 제외됩니다.
> 공용 사이트에는 편집 승인된 한국어 제목·요약·원문 근거가 있는 자료만 표시됩니다.
> 원시 수집 건수는 게시 기사 수가 아닙니다. 편집 담당자의 명시적 검토 없이 `review_status=approved`로 바꾸지 마세요.
> `undated.json`도 필수 아카이브입니다. 삭제하거나 월별 파일만 로딩하면 과거 보고서가 사라질 수 있습니다.
>


**공개 ESG 이슈를 하루 한 번 수집하고, 한국어 요약이 확보된 내용은 그 근거를 표시하며, 과거 기록은 계속 보관하는 모바일 웹사이트.**

## 이번 버전에서 실제 구현한 기능

- **반응형 모바일 웹사이트**: 기존 v3 레이아웃 유지 및 작은 화면 최적화.
- **검색**: 제목(영문/한글), 요약, 발행처, 주제·시사점 검색. 여러 필터를 동시 적용.
- **자료 분류**: ESG 뉴스 / 규제·공시기준 / 컨설팅 리포트, 발행처·컨설팅 그룹(MBB / Big4 / 기타) 필터.
- **날짜·기간 선택**: 어제의 브리핑, 전체 기간, 최근 7/30/90/365일, 시작~종료 날짜 직접 선택.
- **누적 보관**: 월별 `data/archive/YYYY-MM.json`. 이미 저장된 자료를 덮어쓰거나 700건 등으로 잘라내지 않음. 전체 목록을 정적 검색 인덱스로 빌드.
- **중복 제거·유사 보도 묶기**: 같은 발행처의 유사 제목은 중복 수집하지 않고, 뉴스 제목 간 유사도가 높은 경우만 함께 표시. 다른 보도는 원문 링크를 유지.
- **요약 근거**: 기존 확인 자료, AI 공개 본문 기반, AI 일부 발췌 기반, 요약 미제공을 구분.
- **규제 트래커**: 공식 문서와 대조한 단계·적용 시기·대상·중요 변경사항·이력. **기사 수집만으로 규제 상태를 갱신하지 않음**.
- **관심 자료 저장**: 기기 내 브라우저 localStorage에 북마크. 로그인/기기 간 동기화 없음.
- **CSV 다운로드**: 화면에서 현재 조건에 맞는 검색 결과를 CSV 파일로 내보냄.
- **수집 현황 표시**: 마지막 실행 시각, 목표 브리핑 날짜, 정상 수집한 출처 수, 전체 누적 건수.
- **GitHub Pages 배포·GitHub Actions**: 별도 상시 서버 없이 매일 05:00 Asia/Seoul 1회 예약 수집, 최신 정적 파일 배포.

## 정확히 구분해야 하는 기능

**작동하는 기능**: 위 프런트엔드, 기본 자료 열람·필터·CSV, 수집/중복/보관 코드, 예약 워크플로의 구성, AI 연동 코드.

**아직 실제 운영 검증이 필요한 기능**: 공식 사이트별 신규 자료가 빠짐없이 발견되는지, 외부 페이지의 원문 추출, 실제 무료 AI 계정·키의 사용 가능 여부, 장기간의 예약 실행 안정성. 이 패키지는 **배포되지 않았고 실제 매일 자동 수집을 시작하지 않은 코드**입니다. 기존 10건은 초기 참고자료이며 현일의 신규 보도가 아닙니다.

**AI 요약 관련 중요한 한계**

- Gemini API 키(`GEMINI_API_KEY`)가 없어도 사이트/수집/아카이브는 작동합니다. 이때는 기사 제목과 원문 링크만 표시합니다.
- 모델 `GEMINI_MODEL` 기본값은 예시(`gemini-3.5-flash-lite`)입니다. 실제 지원 여부·무료 이용 한도는 **해당 AI Studio 프로젝트**에서 확인해야 합니다. 무료 티어가 제공되지 않을 수도 있습니다. 결제 계정과 연결해 무료를 초과하면 과금될 수 있으므로 **0원 운영이 절대조건이라면 결제 계정을 연결하지 마세요**.
- 공개 PDF의 경우 일부 페이지·본문을 텍스트로 추출할 수 있으나, 스캔 PDF는 OCR 없이 요약할 수 없습니다.
- RSS(특히 Google News)는 원문이 아닌 뉴스 검색 링크를 제공할 수 있습니다. 링크가 원문까지 일반 HTTP 리디렉션되지 않으면 AI가 자료를 읽은 척 요약하지 않습니다.
- `scripts/feeds.json`에서 기관별 `allow_ai` 기본값은 `false`입니다. 공개 자료라 해도 보고서의 재사용·요약 허용 여부를 검토하기 전에는 공개 AI 요약을 수행하지 않습니다. EU의 일부 공식 소스만 조건부 허용(robots 확인, 텍스트 추출 등)합니다. **McKinsey는 게시된 재사용 규정을 고려해 자동 AI 요약 제외**하고 원문 링크만 제공하도록 해뒀습니다.
- AI 결과는 원문 사실 확인을 대신하지 않으며, 공식 규제의 법적 단계는 사람의 원문 검증이 필요합니다.
- 소스 RSS는 기사 전체를 보장하는 데이터베이스가 아닙니다. 발행 시간과 검색 노출 시간은 다를 수 있어 최근 4일을 매일 재확인하며, 같은 항목은 한 번만 저장합니다.

## 0원으로 동아리 명의 배포하기

1. [GitHub 조직 생성](https://github.com/organizations/plan) 후 **최소 2명 Owner**, 개인별 2단계 인증 설정. 공동 계정 비밀번호 공유 금지.
2. 조직 소유로 `kmba-esg-brief` **Public** 저장소 생성.
3. 이 ZIP의 전체 내용을 저장소 루트에 업로드. `.github/workflows/update-brief.yml` 등의 숨김 파일도 빠짐없이 포함.
4. Settings → Pages → Build and deployment → **Source: GitHub Actions**.
5. Settings → Actions → General → Workflow permissions → **Read and write permissions** (조직 정책에서 허용해야 함).
6. Actions → **ESG Brief | Daily collect + Publish Pages** → Run workflow. `run_collection=true`를 선택하면 이 실행에서 RSS 수집도 시도.
7. 성공 후 Settings → Pages에 표시된 무료 주소 `https://<조직명>.github.io/kmba-esg-brief/`로 접속.

**주의**: 예약 실행은 정각을 보장하지 않으며 무활동 상태에서 비활성화될 수 있습니다. 매월 `Actions` 실행 결과를 확인하세요.

## 자동화 스케줄

`.github/workflows/update-brief.yml`에 UTC `0 20 * * *` 지정 → **다음 날 오전 5:00 KST**. (한국은 DST 없음.)

- 예: 한국시간 12월 30일 05:00 예약 실행은 12월 29일 발행물을 브리핑 대상으로 삼음.
- 수집 자체는 최근 4일 범위의 피드 검색 결과까지 확인하며 신규/기존 중복 여부를 검사. 해외 발표 지연과 주말 누락 완화 목적.
- 수집 결과는 월별 아카이브로 기록하고, 같은 Actions 워크플로에서 Pages를 다시 배포.
- RSS 전체가 오류일 때는 기존 아카이브를 변경하지 않고 **이전 사이트를 게시**, 로그에 실패 경고 기록.

## AI를 붙이고 싶은 경우 (선택)

1. [Google AI Studio](https://aistudio.google.com/apikey)에서 사용할 프로젝트의 **무료 이용 자격**을 확인하고 API 키 발급.
2. GitHub 저장소 Settings → Secrets and variables → Actions → New repository secret → `GEMINI_API_KEY`로 등록. 공개 저장소 파일이나 프런트엔드에는 절대 넣지 않음.
3. 필요하다면 같은 화면의 `Variables`에 `GEMINI_MODEL`을 추가해 **실제 무료 티어가 제공되는 모델 ID**를 지정.
4. `scripts/feeds.json`에서 **재사용 조건을 검토하고 허용된 특정 출처에만** `allow_ai: true`로 설정.
5. Actions 수동 실행으로 1회 시험 후 `summary_type: ai`, `summary_basis: full_text` 또는 `excerpt`인 항목이 나오는지 확인.
6. 무료 할당량을 넘으면 AI 요약은 중단·지연되지만 자료 수집 자체는 계속 진행. 실수로 과금되지 않도록 계정 결제 설정을 확인.

## 운영진이 수동 검증하는 규제

`data/regulations.json`의 `status`, `application_label`, `scope`, `history`, `official_url`, `verified_at`은 담당자가 공식 자료를 확인할 때만 업데이트합니다. **ESRS 초안·채택·발효·적용**처럼 서로 다른 법적 상태를 자동 기사 제목만으로 추정하면 안 됩니다.

## 로컬 실행

```bash
python -m pip install -r requirements.txt
python -m unittest discover -s tests -p 'test_*.py'
python scripts/build_site.py --demo
python -m http.server 8000 -d _site
# http://localhost:8000
```

실제 네트워크 수집을 테스트하려면 `python scripts/collect.py --dry-run --no-ai` (기존 파일 변경 없음). 인터넷 접근이 가능한 환경에서만 실행됩니다.

## 저장소 구성

```text
index.html                              검색·기간·필터·규제·카드·운영정보 화면
assets/app.js                          검색, 날짜, 북마크, 묶기, CSV
assets/style.css                       반응형 스타일
scripts/collect.py                     RSS 수집, 보존, 요약 옵션, 중복 통합
scripts/build_site.py                  정적 검색 목록 생성
scripts/feeds.json                     검색 출처·허용정책
requirements.txt                       requests/beautifulsoup4
data/archive/YYYY-MM.json              월별 누적 이슈 데이터
data/articles.json                      이전 버전 초기 참고 데이터 (실제 검색에는 월별 아카이브 사용)
data/regulations.json                  공식 원문 확인된 규제 트래커
data/collection_status.json            마지막 자동 수집 현황 (첫 실행 시 생성)
.github/workflows/update-brief.yml     매일 05시 수집, 테스트, 배포
OPERATIONS_HANDOVER.md                 차기 운영진 체크리스트
```

## 향후 고도화 고려 사항

10,000건 이상 자료가 누적되면 현재 단일 `data/catalog.json` 검색 목록이 모바일에서 무거워질 수 있습니다. 그때는 월별 분할 조회·검색 인덱스만 우선 전송하는 방식으로 고도화할 수 있습니다. 수집 출처별 이용약관, 저작권 및 데이터 품질이 가장 큰 운영 이슈입니다.
