# E-SQUARE · ESG Issue Brief 인수인계 체크리스트

## 긴급 운영 정책 (2026-12-31)
- **매일 자동 수집은 일시 중단.** `.github/workflows/update-brief.yml`의 예약 실행을 임의로 재활성화하지 말 것.
- 자동 수집으로 발견된 자료는 **검토 대기**이며, 공개용 카탈로그에 포함되지 않음.
- 운영진이 원문·발행일·발행처·ESG 관련성·한국어 제목·요약을 직접 검토한 뒤에만 게시.
- 신규 기사 승인에는 `review_status: approved`, `source_checked: true`, `verified_at`, `title_ko`, `summary`, `url`이 필요.
- 일일 브리핑 대상에 포함하려면 `daily_brief: true`도 지정. 5~7건 선별이 초기 목표.
- 기존 편집 자료(`curated: true`)는 보존되나 검증 없이 이 값을 자동으로 부여하지 말 것.
- `data/archive/undated.json`은 **영구 보존 대상**. 월별 JSON과 함께 로딩·병합해야 함.
- GitHub의 자동 테스트와 공개 사이트 검증 이후 재개 결정.


## 1. 소유권과 보안
- GitHub Organization Owner 2인 이상 유지(퇴임자 제거 전에 후임자 확인).
- 2FA를 각자 설정하고 비밀번호를 공유하지 않음.
- API 키가 있다면 GitHub Secrets에만 보관. 운영진 변경 시 교체 및 API 사용량 확인.
- Google AI Studio에서 선택 모델의 무료 요금제 가능 여부를 확인하고, 예상치 못한 유료 과금 설정 금지.

## 2. 월 1회 상태 확인 (최소)
- GitHub Actions 최신 실행 날짜, 실패 여부, 검색 피드 성공 개수를 확인.
- 웹사이트의 `DATA HEALTH` 마지막 성공 시각이 최근인지 확인.
- 뉴스·규제·컨설팅 각각 최근 수집되는지 최소 1~2건 출처 대조.
- 영어 기사는 AI 요약이 원문을 실제 읽었는지 배지를 확인.
- 수정된 규제 단계는 반드시 `data/regulations.json`에서 공식 자료와 검증 날짜 업데이트.

## 3. 오류가 나면
- 전체 RSS 실패: `Actions → 실패한 Workflow → Collect step`에서 DNS, 403/429, 피드 변경 확인.
- 자료 없을 때: Google News 검색 인덱싱 지연이나 RSS 누락 가능성. 해당 발행처 공식 페이지 확인.
- AI 요약 없음: `GEMINI_API_KEY`, 무료 모델 자격/한도, RSS 원문 접근, `allow_ai` 설정 확인. **제목만으로 요약 생성하지 않음**.
- 사이트가 업데이트 안 됨: `Settings → Pages → Source: GitHub Actions`, 마지막 deploy job 로그 확인.
- 임의 웹사이트로 연결되는 원문: 신규 원문 출처를 검증하고 링크 수정.

## 4. 후임자 필수 전달 사항
- Organization URL, Repository URL, Pages URL
- 수집 출처 목록 및 콘텐츠 재사용 제약 (`scripts/feeds.json`)
- Actions 수동 실행 방법
- 규제 원문 검증 담당자와 기준 날짜
- 운영 매뉴얼, API 키 교체 절차 (키 자체는 문서에 기재하지 않음)
- 아카이브의 장기 보관 필요성 및 월별 백업 정책

## 5. 무단 변경 방지
- 학생 개인 API 키 또는 개인 유료 서비스에 종속되지 않도록 관리.
- 공개 저장소에 원문 전문·개인정보·기업 내부 문서 저장하지 않음.
- 신규 운영진이 일일 수집에 책임을 갖도록 월별 점검 일정을 합의.

## 자료 등록 시 화면 표시 규칙 (v7.2)

- 뉴스의 출처 표시는 `summary_basis`로 정해집니다. 정부·기관의 공식 원문을 확인한 경우에만 `official_source_checked`를 쓰고, 언론 기사를 바탕으로 했다면 `source_checked`를 씁니다. 화면에는 각각 "공식 원문 확인", "언론 보도 확인"으로 나옵니다.
- `data/regulations.json`의 `related_articles`에 자료 ID를 넣으면 그 발표는 정책 목록에서 빠지고 해당 정책 화면의 "관련 발표"에 표시됩니다. 통합 검색에서는 계속 찾을 수 있습니다.
- `implication`(주요 시사점)에는 그 자료에만 해당하는 내용을 씁니다.
- 자료별 공유 페이지와 미리보기 카드는 빌드할 때 자동으로 만들어집니다. ID에는 영문·숫자·`-`·`_`·`.`만 사용합니다.
