# 주식 에이전트 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 사용자의 매매 원칙 문서를 기준으로 시황 브리핑, 종목 추천, 매수 전 조언을 해 주는 에이전트를 BrainLock 앱에 붙인다.

**Architecture:** 코드가 키움 데이터(순위, 업종지수, 통합 봉차트, 테마 소속)를 모으고 지표와 차트 PNG를 만든 뒤, 이 PC의 Claude Code를 `claude -p`로 한 번 실행해 정해진 JSON 형식의 판단을 받는다. 모든 코드는 `client/`의 서버 쪽과 `shared/`에 둔다. Claude 호출은 `claude.server.ts` 한 파일에만 있다.

**Tech Stack:** React Router 7 (SSR, Node), React 19, TailwindCSS v4, `@brain-lock/kiwoom`(axios), `@tanstack/react-query`, `node:test` + `tsx` 테스트, Claude Code CLI(`claude -p`), PNG 변환 라이브러리(Task 4에서 결정).

**Spec:** `docs/superpowers/specs/2026-12-14-stock-agent-design.md`

## Global Constraints

- `any` 금지. `unknown`, 제네릭, 명시적 타입을 쓴다. strict 모드.
- 기존 코드 스타일을 따르고, 요청 범위 밖 코드는 고치지 않는다 (CLAUDE.md).
- `docs/agent/` 아래 파일(정리 노트, 원칙 문서, 스파이크 기록, 실행 기록)은 커밋하지 않는다. 이미 `.gitignore`에 있다.
- 강의 문장이나 설명을 옮긴 글을 코드, 테스트, 커밋되는 문서에 넣지 않는다. 이평선 기간·시간 경계·거래대금 하한 같은 개별 수치는 넣어도 된다.
- `ANTHROPIC_API_KEY`를 `.env*`에 추가하지 않는다. Claude 자식 프로세스 환경에서는 제거한다.
- 차트·지표·거래대금은 모두 통합(KRX+NXT) 기준이다.
- 에이전트는 주문을 내지도 막지도 않는다. `TradeConfirmModal`의 기존 체크박스 세 개와 주문 버튼 동작은 바꾸지 않는다.
- Claude 실행은 동시에 한 건. 자동 재시도 없음.
- 대기 시간 기준: 조언·브리핑 60초, 추천 120초.
- 테스트 실행: `client/`에서 `npx tsx --test app/agent/<파일>.test.ts`, `shared/` 파일은 저장소 루트에서 `npx tsx --test shared/<파일>.test.ts`.
- 타입 검사: 루트에서 `npm run typecheck`.
- 작업 브랜치: `feat/stock-agent` (현재 `master`). 커밋은 사용자가 실행을 승인하면서 허용한 경우에만 한다. 커밋 메시지는 기존 형식(`feat: …`, `fix: …`, 한국어)을 따르고 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`로 끝낸다.
- 작업 트리에 이 계획과 무관한 수정(`client/app/routes/trade/components/TradeConfirmModal.tsx`)과 추적되지 않는 파일(`AGENTS.md`, `.agents/`, `.codex/`)이 있다. 건드리지 말고, Task 7에서 모달을 고칠 때는 사용자의 기존 수정 위에 얹는다.

## Review Focus

1. **장이 닫힌 시간(밤, 주말)에 실행** — 실패하지 않고 마지막 봉으로 판단하며, 시간대는 "마감"으로 표시한다. → Task 3 테스트
2. **봉 수가 이평 기간보다 적은 종목(신규 상장)** — 해당 이평은 `null`이고 `NaN`이나 예외가 나오지 않는다. → Task 3 테스트
3. **Claude Code 미설치·미로그인, 또는 형식에 맞지 않는 응답** — 원인을 구분한 오류가 화면에 나오고 주문은 그대로 가능하다. → Task 5 테스트, Task 7 수동 확인
4. **거래대금 순위에도 테마에도 없는 종목의 조언** — 빈 값으로 넘기고 정상 동작한다. → Task 7 테스트
5. **버튼 연타와 일부 후보의 차트 조회 실패** — 두 번째 요청은 "실행 중"으로 거절되고, 추천은 실패한 후보만 빼고 진행한다. → Task 5, Task 9 테스트

키움 가격 문자열의 부호 접두(`+72800`, `-72800`)는 Task 2 테스트가 다룬다.

---

## File Structure

| 파일 | 책임 |
| --- | --- |
| `docs/agent/spike-findings.md` (미커밋) | 스파이크 결과와 그로 확정된 옵션 |
| `docs/agent/principles.md` (미커밋) | 판단 기준 문서. 규칙 ID 포함 |
| `shared/chart.ts` | 키움 일봉·분봉 조회, 봉 배열 변환 |
| `shared/themeGroups.ts` | 키움 테마 소속 조회 (스파이크에서 API가 확인된 경우만) |
| `client/app/agent/indicators.ts` | 이평, 배열, 거래량 배수, 고저점, 되돌림 (순수 함수) |
| `client/app/agent/session.ts` | 현재 시간대 구간 판정 (순수 함수) |
| `client/app/agent/chartImage.server.ts` | 봉 배열 → PNG 파일 |
| `client/app/agent/principles.server.ts` | 원칙 문서 읽기, 규칙 ID 검증 |
| `client/app/agent/claude.server.ts` | `claude -p` 실행, 실행 기록 폴더, 동시 실행 제한 |
| `client/app/agent/schemas.ts` | 세 기능의 결과 타입과 JSON 스키마 |
| `client/app/agent/prompts.ts` | 기능별 지시문 |
| `client/app/agent/latestBriefing.server.ts` | 최근 브리핑 한 건 메모리 보관 |
| `client/app/agent/advice.server.ts` / `briefing.server.ts` / `recommend.server.ts` | 기능별 수집과 실행 |
| `client/app/routes/api/agent.advice.ts` / `agent.briefing.ts` / `agent.recommend.ts` | POST 엔드포인트 |
| `client/app/routes/agent.tsx` | `/agent` 페이지 |
| `client/app/routes/trade/hooks/useAgentAdvice.ts` | 조언 요청 훅 |
| `client/app/routes/trade/components/AgentAdvicePanel.tsx` | 모달 안의 조언 표시 |

---

### Task 0: 스파이크 (버리는 코드)

설계의 미확인 사항을 실제로 확인한다. 코드는 스크래치 폴더에 두고 커밋하지 않는다. 결과만 `docs/agent/spike-findings.md`에 남긴다.

**Files:**
- Create: `docs/agent/spike-findings.md`

**Interfaces:**
- Produces: Task 2, 5, 6이 읽는 확정 사항 — 통합 차트 조회 방법, 테마 API 유무와 응답 형태, `claude -p` 옵션 구성, 원칙 문서 전달 방법, 모델, 측정된 소요 시간.

- [ ] **Step 1: 키움 테마 API 확인**

키움 REST API 문서에서 테마 그룹 조회와 테마 구성 종목 조회 API가 있는지 찾는다. 있으면 운영 환경에서 한 번씩 호출해 응답 필드(테마 코드·이름, 구성 종목 코드, 등락률 등)를 기록한다. 호출은 기존 `kiwoomClient`를 쓰는 일회용 스크립트로 한다(`npx tsx <스크립트>`, 루트의 `.env` 로드).
기록: API ID, 요청 본문, 응답 예시(종목 3개 분량), 전체 테마 수, 한 번에 다 받을 수 있는지.

- [ ] **Step 2: 통합 차트 조회 확인**

`ka10080`(분봉), `ka10081`(일봉)을 종목코드 `005930_AL`로 호출한다. 확인할 것:
- 분봉 `cntr_tm`에 08시대와 15:30 이후 봉이 있는가
- 한 번의 응답에 봉이 몇 개 오는가, `cont-yn`/`next-key` 연속조회가 필요한가 (일봉 300개, 30분봉 600개 기준)
- 가격 필드에 부호 접두가 붙는가
- 응답 봉의 정렬 순서(최신순인지)
- 거래대금 순위(`ka10032`)의 `stk_cd`가 `_AL` 접미 없이 오는가

- [ ] **Step 3: `claude -p` 확인**

저장소 밖의 빈 폴더에서 실행한다. 테스트용 PNG 한 장(아무 차트 이미지)과 5천 자 정도의 임시 지침 파일을 준비한다. 확인할 것:
- 프롬프트에 PNG 절대 경로를 적고 Read만 허용했을 때 이미지를 읽고 내용을 설명하는가
- `--output-format json --json-schema '<스키마>'` 결과의 `structured_output`이 스키마대로 오는가 (5회 반복)
- Read 외 도구를 막고 권한 프롬프트 없이 끝나게 하는 옵션 조합
- 사용자의 전역 플러그인·훅(superpowers의 SessionStart 훅 등)이 실행에 끼어드는가. 끼어들면 끄는 옵션(`claude --help`와 공식 문서에서 찾는다. `--bare`는 구독 로그인을 쓰지 않으므로 쓸 수 없다)
- 긴 지침(원칙 문서 분량, 약 5만 자)을 넘기는 방법: 시스템 프롬프트 옵션 또는 파일을 Read로 읽게 하기. 두 방법의 소요 시간 비교
- 이미지 3장 + 지침 5만 자 기준 소요 시간을 `opus`, `sonnet` 각각 3회 측정
- Node `child_process.spawn`으로 Windows에서 실행할 때의 문제(실행 파일 경로, `shell` 옵션 필요 여부, 한글 인자 인코딩). 긴 프롬프트는 인자 대신 stdin으로 넘길 수 있는지
- `ANTHROPIC_API_KEY`가 없는 환경에서 구독 로그인으로 실행되는지 (`total_cost_usd` 필드와 무관하게 로그인 방식을 확인)

- [ ] **Step 4: 결과 기록과 판단**

`docs/agent/spike-findings.md`에 위 항목별 결과와 확정 사항을 적는다. 다음 경우 **작업을 멈추고 사용자에게 보고한다**:
- 키움에 테마 API가 없다 → Task 6을 건너뛰고, 뉴스 데이터를 1차로 당길지 상의
- 이미지 3장 조언이 가장 빠른 구성으로도 60초를 넘는다 → 차트 장수 축소, 모델 변경, API 전환 중 선택을 상의
- `_AL` 조회가 통합 봉을 주지 않는다 → 통합 기준을 만들 다른 방법을 상의
- 전역 훅을 끌 방법이 없다 → 영향(소요 시간, 출력 오염)을 보고하고 상의

---

### Task 1: 원칙 문서

**Files:**
- Create: `docs/agent/principles.md`
- Read: `docs/agent/source-notes/*.md` (4개)

**Interfaces:**
- Produces: 규칙 ID 표기 `[기법-번호]` (예: `[눌림목-3]`, `[대장주-2]`). 정규식 `\[[가-힣A-Za-z0-9]+-\d+\]`에 맞아야 한다. Task 5의 `loadPrinciples`가 이 표기를 읽는다.
- Produces: 문서 끝의 `## 수치` 절 — 코드 상수가 될 값의 목록(시간대 경계, 시간대별 거래대금 하한, "오늘 강한 종목" 기준, 통합 분봉 이평 기간, 수렴 판정 폭). Task 3, 8, 9가 이 값을 쓴다.

- [ ] **Step 1: 사용자 질문 목록 만들기**

노트 4개에서 다음만 추린다: (a) 값이 둘로 적힌 기준(1번 구간 끝 10:00/10:30, 2번 구간 끝 14:00/13:30, 장초 회피 시간 9:05/9:10/9:20 등), (b) 판독 불확실 표시 중 조건이나 숫자가 달라지는 것. 사례 종목명·날짜 메모는 버린다. 페이지 번호와 함께 한 번에 묻는다. 필요하면 해당 페이지 이미지를 다시 뽑아 보여 준다(원본 PDF는 `C:\Users\kimwi\Downloads\`의 두 파일).

- [ ] **Step 2: 문서 작성**

구성 순서: ① 판단 순서(시장 → 테마 → 대장주 → 일봉 → 분봉) ② 시간대 구간(프리·정규 1·2·3·애프터, 통합 기준) ③ 시장·테마·대장주 판정 ④ 종목 선정과 제외 유형 ⑤ 기초 판단(캔들, 거래량, 이평, 지지·저항, 파동, 패턴) ⑥ 매수 기법별 진입·금지·손절·청산 ⑦ 매도 신호 ⑧ 용어 ⑨ 수치.
규칙:
- 슬라이드와 필기가 다르면 필기 값을 쓴다.
- 분봉 이평은 통합차트 환산값으로 적는다.
- 기법마다 `판단 가능 범위: 가능 | 부분 | 조건만`과, 부분·조건만인 경우 사용자가 직접 확인할 항목을 적는다.
- 강의 문장을 옮기지 않고 조건과 숫자를 자기 말로 적는다. 사례 설명은 뺀다.
- 분량은 노트 합계(약 23만 자)의 1/4 이하.

- [ ] **Step 3: 확인**

- 규칙 ID가 중복 없이 정규식에 맞는지 스크립트로 확인: `grep -o -E "\[[가-힣A-Za-z0-9]+-[0-9]+\]" docs/agent/principles.md | sort | uniq -d` → 출력 없음
- 노트 4개의 섹션 제목 목록과 대조해 빠진 기법이 없는지 확인하고, 뺀 것은 이유를 문서 끝에 적는다.
- 사용자에게 문서를 보여 주고 틀린 곳을 받는다.

---

### Task 2: 키움 차트 조회

**Files:**
- Create: `shared/chart.ts`, `shared/chart.test.ts`
- Modify: `shared/index.ts` (내보내기 추가), `shared/types.ts` (요청·응답 타입 — `docs/kiwoom_chart_api.md`의 타입 정의를 따른다)

**Interfaces:**
- Consumes: `kiwoomClient` (`shared/client.ts`), Task 0의 통합 조회·연속조회·정렬 순서 확정 사항
- Produces:

```ts
export type Candle = {
  time: string;   // 일봉 "YYYYMMDD", 분봉 "YYYYMMDDHHmmss"
  open: number; high: number; low: number; close: number; volume: number;
};
export type MinuteScope = "1" | "3" | "5" | "10" | "15" | "30" | "45" | "60";
export function toDailyCandles(rows: StockPeriodChartCandle[]): Candle[];
export function toMinuteCandles(rows: StockMinuteChartCandle[]): Candle[];
export function getDailyChart(code: string, count: number): Promise<Candle[]>;
export function getMinuteChart(code: string, scope: MinuteScope, count: number): Promise<Candle[]>;
```

`code`는 접미 없는 6자리 종목코드. 통합 접미는 함수 안에서 붙인다. 반환은 오래된 순, 길이는 최대 `count`.

- [ ] **Step 1: 실패하는 테스트 작성** (`shared/chart.test.ts`, 기존 `shared/sector.test.ts` 형식)

```ts
test("toMinuteCandles: 부호 접두를 떼고 오래된 순으로 정렬한다", () => {
  const rows = [
    { cur_prc: "-72800", open_pric: "+73000", high_pric: "+73100", low_pric: "-72700", trde_qty: "1500", cntr_tm: "20261214090300", acc_trde_qty: "0", pred_pre: "0", pred_pre_sig: "5" },
    { cur_prc: "+73000", open_pric: "+72900", high_pric: "+73050", low_pric: "+72850", trde_qty: "900", cntr_tm: "20261214090000", acc_trde_qty: "0", pred_pre: "0", pred_pre_sig: "2" },
  ];
  assert.deepEqual(toMinuteCandles(rows), [
    { time: "20261214090000", open: 72900, high: 73050, low: 72850, close: 73000, volume: 900 },
    { time: "20261214090300", open: 73000, high: 73100, low: 72700, close: 72800, volume: 1500 },
  ]);
});
test("toDailyCandles: 빈 배열은 빈 배열", () => {
  assert.deepEqual(toDailyCandles([]), []);
});
```

일봉 변환 테스트도 같은 형태로 하나 추가한다(필드명은 `docs/kiwoom_chart_api.md`의 `StockPeriodChartCandle`).

- [ ] **Step 2: 실패 확인** — `npx tsx --test shared/chart.test.ts` → 함수 없음으로 FAIL
- [ ] **Step 3: 구현** — 변환 함수와 조회 함수. 조회는 `shared/ranking.ts`와 같은 형태. Task 0에서 연속조회가 필요하다고 확인되면 `count`를 채울 때까지 `cont-yn`/`next-key`로 이어 받는다.
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS. `npm run typecheck` 통과.
- [ ] **Step 5: 실제 호출 확인** — 일회용 스크립트로 `getDailyChart("005930", 300)`, `getMinuteChart("005930", "30", 600)`을 호출해 길이, 첫·끝 봉 시각, 08시대 봉 포함 여부를 출력한다.
- [ ] **Step 6: 커밋** — `feat: 키움 일봉·분봉 차트 조회 (통합 기준)`

---

### Task 3: 지표 계산과 시간대 구간

**Files:**
- Create: `client/app/agent/indicators.ts`, `client/app/agent/indicators.test.ts`, `client/app/agent/session.ts`, `client/app/agent/session.test.ts`

**Interfaces:**
- Consumes: `Candle` (Task 2), 원칙 문서 `## 수치` 절의 값 (Task 1)
- Produces:

```ts
// indicators.ts
export const DAILY_MA_PERIODS = [3, 5, 10, 20, 33, 45, 60, 120, 240] as const;
export const MINUTE_MA_PERIODS: readonly number[]; // 원칙 문서의 통합 분봉 이평 기간
export const CONVERGE_PCT: number; // 수렴 판정 폭(%). 원칙 문서에 수치가 없으면 3으로 두고 "임의값"이라고 주석

export type Alignment = "정배열" | "역배열" | "혼조";
export type IndicatorSummary = {
  lastClose: number;
  ma: Record<number, number | null>;        // 기간 → 마지막 봉의 이평. 봉이 모자라면 null
  gapPct: Record<number, number | null>;    // (종가 - 이평) / 이평 * 100
  alignment: Alignment | null;              // 계산 가능한 이평이 3개 미만이면 null
  converged: boolean | null;                // 단기 3개 이평의 (최대-최소)/종가*100 <= CONVERGE_PCT
  volumeRatio: number | null;               // 마지막 봉 거래량 / 직전 20봉 평균
  swing: { high: number; low: number; retracePct: number } | null;
};
export function sma(values: number[], period: number): (number | null)[];
export function summarize(candles: Candle[], periods: readonly number[], swingLookback: number): IndicatorSummary;

export type DailyLevels = {
  prevHigh: number; prevLow: number; prevClose: number;
  high60: number; high250: number | null;
  isNewHigh60: boolean; isNewHigh250: boolean | null;
};
export function dailyLevels(daily: Candle[]): DailyLevels | null; // 봉이 2개 미만이면 null

// session.ts
export type SessionZone = "장전" | "프리" | "1구간" | "2구간" | "3구간" | "애프터" | "마감";
export function getSessionZone(now: Date): SessionZone;
```

`swing`: 최근 `swingLookback`봉에서 최고가와, 그 최고가 이전의 최저가를 찾는다. `retracePct = (high - lastClose) / (high - low) * 100`. `high === low`이거나 봉이 모자라면 `null`.
`alignment`: 계산 가능한 이평을 기간 오름차순으로 놓았을 때 값이 내림차순이면 정배열, 오름차순이면 역배열, 그 외 혼조.
`getSessionZone`: 실행 PC의 시간대와 무관하게 KST로 판정한다. 토·일은 "마감". 공휴일은 판정하지 않는다(주석으로 남긴다). 경계: 08:00 이전 장전, 08:00~09:00 프리, 09:00부터 1구간, 1·2구간 끝은 Task 1에서 사용자가 정한 값, 15:30~20:00 애프터, 20:00 이후 마감.

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
// indicators.test.ts
test("sma: 기간보다 봉이 적으면 전부 null", () => {
  assert.deepEqual(sma([1, 2], 3), [null, null]);
});
test("sma: 3기간", () => {
  assert.deepEqual(sma([1, 2, 3, 4], 3), [null, null, 2, 3]);
});
test("summarize: 신규 상장처럼 봉이 5개뿐이면 긴 이평은 null이고 NaN이 없다", () => {
  const s = summarize(flat(5, 1000), DAILY_MA_PERIODS, 60);
  assert.equal(s.ma[3], 1000);
  assert.equal(s.ma[240], null);
  assert.equal(s.gapPct[240], null);
  assert.ok(Object.values(s.ma).every(v => v === null || Number.isFinite(v)));
});
test("summarize: 꾸준히 오른 봉은 정배열", () => {
  assert.equal(summarize(rising(300), DAILY_MA_PERIODS, 60).alignment, "정배열");
});
test("summarize: 꾸준히 내린 봉은 역배열", () => {
  assert.equal(summarize(falling(300), DAILY_MA_PERIODS, 60).alignment, "역배열");
});
test("summarize: 거래량 배수", () => {
  // 직전 20봉 거래량 100, 마지막 봉 300
  assert.equal(summarize(withLastVolume(flat(21, 1000), 300), DAILY_MA_PERIODS, 60).volumeRatio, 3);
});
test("summarize: 되돌림 50%", () => {
  // 저점 1000 → 고점 2000 → 현재 1500
  assert.equal(summarize(swingCandles(1000, 2000, 1500), DAILY_MA_PERIODS, 60).swing?.retracePct, 50);
});
test("summarize: 빈 배열은 예외를 던진다", () => {
  assert.throws(() => summarize([], DAILY_MA_PERIODS, 60));
});
test("dailyLevels: 봉 1개면 null", () => {
  assert.equal(dailyLevels(flat(1, 1000)), null);
});
```

`flat`, `rising`, `falling`, `withLastVolume`, `swingCandles`는 테스트 파일 안의 봉 생성 도우미다.

```ts
// session.test.ts — KST 시각을 UTC Date로 만든다 (KST = UTC+9)
const kst = (iso: string) => new Date(`${iso}+09:00`);
test("평일 07:59 장전", () => assert.equal(getSessionZone(kst("2026-12-14T07:59:00")), "장전"));
test("평일 08:00 프리", () => assert.equal(getSessionZone(kst("2026-12-14T08:00:00")), "프리"));
test("평일 09:00 1구간", () => assert.equal(getSessionZone(kst("2026-12-14T09:00:00")), "1구간"));
test("평일 15:30 애프터", () => assert.equal(getSessionZone(kst("2026-12-14T15:30:00")), "애프터"));
test("평일 20:00 마감", () => assert.equal(getSessionZone(kst("2026-12-14T20:00:00")), "마감"));
test("토요일 10:00 마감", () => assert.equal(getSessionZone(kst("2026-12-12T10:00:00")), "마감"));
```

1·2구간, 2·3구간 경계 테스트는 Task 1에서 확정된 시각으로 두 개 추가한다(경계 1분 전과 경계 시각).

- [ ] **Step 2: 실패 확인** — `cd client && npx tsx --test app/agent/indicators.test.ts app/agent/session.test.ts` → FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS. `npm run typecheck` 통과.
- [ ] **Step 5: 커밋** — `feat(agent): 지표 계산과 시간대 구간 판정`

---

### Task 4: 차트 이미지

**Files:**
- Create: `client/app/agent/chartImage.server.ts`, `client/app/agent/chartImage.test.ts`
- Modify: `client/package.json` (PNG 변환 의존성 1개)

**Interfaces:**
- Consumes: `Candle` (Task 2), `sma` (Task 3)
- Produces:

```ts
export type ChartImageOptions = {
  title: string;                 // 예: "삼성전자 일봉"
  maPeriods: readonly number[];  // 그릴 이평선
  bars: number;                  // 오른쪽 끝에서부터 그릴 봉 수
  outPath: string;               // 절대 경로 .png
};
export function buildChartSvg(candles: Candle[], opts: Omit<ChartImageOptions, "outPath">): string;
export function renderChartPng(candles: Candle[], opts: ChartImageOptions): Promise<void>;
```

그림 구성: 위 3/4는 캔들(양봉 빨강, 음봉 파랑)과 이평선, 아래 1/4는 거래량 막대. 제목, 이평선 범례(기간과 색), 오른쪽 가격 눈금, 아래 시간 눈금을 넣는다. 이평선은 화면에 보이는 봉보다 앞의 봉까지 써서 계산해 왼쪽 끝에서 끊기지 않게 한다. 크기는 가로 1400px 안팎(스파이크에서 Claude가 눈금 글자를 읽을 수 있었던 크기). SVG 문자열을 직접 만들고 PNG로 변환한다. 변환 라이브러리는 Windows에서 네이티브 빌드 없이 설치되는 것으로 고른다(`@resvg/resvg-js` 권장). 한글 글꼴이 깨지지 않는지 확인한다.

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
test("buildChartSvg: 봉 수만큼 캔들 몸통이 있고 범례에 이평 기간이 있다", () => {
  const svg = buildChartSvg(rising(100), { title: "테스트 일봉", maPeriods: [5, 20], bars: 60 });
  assert.equal((svg.match(/class="candle"/g) ?? []).length, 60);
  assert.ok(svg.includes("테스트 일봉"));
  assert.ok(svg.includes(">5<") && svg.includes(">20<"));
});
test("buildChartSvg: 봉이 bars보다 적으면 있는 만큼만 그린다", () => {
  const svg = buildChartSvg(rising(10), { title: "t", maPeriods: [5], bars: 60 });
  assert.equal((svg.match(/class="candle"/g) ?? []).length, 10);
});
test("renderChartPng: PNG 파일을 만든다", async () => {
  const out = path.join(os.tmpdir(), `chart-${Date.now()}.png`);
  await renderChartPng(rising(100), { title: "t", maPeriods: [5, 20], bars: 60, outPath: out });
  const head = (await fs.readFile(out)).subarray(0, 8);
  assert.deepEqual([...head], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
});
```

- [ ] **Step 2: 실패 확인** — `cd client && npx tsx --test app/agent/chartImage.test.ts` → FAIL
- [ ] **Step 3: 의존성 설치와 구현** — `npm install <라이브러리> -w @brain-lock/client`
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS
- [ ] **Step 5: 눈으로 확인** — 실제 종목의 일봉 120봉, 30분봉, 3분봉으로 PNG 3장을 `docs/agent/`에 만들고 열어서 HTS 화면과 비교한다(캔들 색, 이평선 위치, 한글, 눈금). 사용자에게 한 장 보여 준다.
- [ ] **Step 6: 커밋** — `feat(agent): 봉차트 PNG 생성`

---

### Task 5: 원칙 문서 읽기와 Claude 호출

**Files:**
- Create: `client/app/agent/principles.server.ts`, `client/app/agent/principles.test.ts`, `client/app/agent/claude.server.ts`, `client/app/agent/claude.test.ts`, `client/app/agent/fixtures/fake-claude.mjs`

**Interfaces:**
- Consumes: Task 0의 `claude -p` 옵션 구성, 원칙 문서 전달 방법, 모델, 시간 제한
- Produces:

```ts
// principles.server.ts
export const PRINCIPLES_PATH: string; // 저장소 루트 기준 docs/agent/principles.md 의 절대 경로
export function extractRuleIds(text: string): Set<string>;          // "[눌림목-3]" → "눌림목-3"
export function loadPrinciples(): Promise<{ text: string; ruleIds: Set<string> }>;
export function unknownRuleIds(used: string[], known: Set<string>): string[];

// claude.server.ts
export type AgentKind = "briefing" | "recommend" | "advice";
export type AgentErrorCode = "busy" | "claude_unavailable" | "timeout" | "invalid_output" | "principles_missing";
export class AgentError extends Error { code: AgentErrorCode }
export type ClaudeRequest = {
  kind: AgentKind;
  instruction: string;                 // 기능별 지시문
  data: unknown;                       // input.json으로 저장되고 프롬프트에 들어가는 수치
  imagePaths: string[];                // runDir 안의 PNG 절대 경로
  schema: Record<string, unknown>;     // JSON 스키마
  runDir: string;                      // createRunDir로 만든 폴더
};
export type ClaudeResult<T> = { output: T; unknownRuleIds: string[]; durationMs: number };
export function createRunDir(kind: AgentKind): Promise<string>;   // docs/agent/runs/<YYYYMMDD-HHmmss>-<kind>/
export function runClaude<T extends { ruleIds: string[] }>(
  req: ClaudeRequest,
  opts?: { command?: string; args?: string[]; timeoutMs?: number },
): Promise<ClaudeResult<T>>;
```

동작:
- 이미 실행 중이면 즉시 `AgentError("busy")`.
- `loadPrinciples` 실패(파일 없음) → `AgentError("principles_missing")`.
- `runDir`에 `input.json`을 쓰고, `cwd: runDir`로 자식 프로세스를 띄운다. 환경 변수는 `process.env`에서 `ANTHROPIC_API_KEY`를 뺀 것.
- 실행 파일을 찾지 못함(`ENOENT`) 또는 0이 아닌 종료 코드 → `AgentError("claude_unavailable")`. 메시지에 stderr 앞부분을 넣는다.
- 시간 초과(기본값은 Task 0 결과, 초깃값 180초) → 프로세스를 죽이고 `AgentError("timeout")`.
- stdout JSON에 `structured_output`이 없거나 파싱 실패 → `AgentError("invalid_output")`.
- 성공하면 `output.json`을 쓰고, `output.ruleIds` 중 원칙 문서에 없는 ID를 `unknownRuleIds`로 돌려준다.
- 어느 경로로 끝나든 "실행 중" 상태를 푼다.
- `opts.command`/`opts.args`는 테스트용이다. 기본값은 `claude`와 Task 0에서 확정한 옵션.

`fake-claude.mjs`: 환경 변수 `FAKE_MODE`에 따라 동작하는 테스트용 실행 파일. `ok` → `{"structured_output": {"ruleIds": ["눌림목-1", "없는규칙-9"], "hasKey": <ANTHROPIC_API_KEY 존재 여부>}}` 출력, `nostruct` → `{"result": "text"}` 출력, `fail` → stderr에 "not logged in" 쓰고 종료 코드 1, `slow` → 5초 대기.

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
// principles.test.ts
test("extractRuleIds: 대괄호 ID만 뽑는다", () => {
  const ids = extractRuleIds("조건 [눌림목-3] 그리고 [대장주-12], [링크](x) 는 아님");
  assert.deepEqual([...ids].sort(), ["눌림목-3", "대장주-12"]);
});
test("unknownRuleIds", () => {
  assert.deepEqual(unknownRuleIds(["눌림목-3", "가짜-1"], new Set(["눌림목-3"])), ["가짜-1"]);
});

// claude.test.ts — command: process.execPath, args: [fake-claude.mjs 경로]
// loadPrinciples는 임시 원칙 파일을 가리키도록 PRINCIPLES_PATH를 환경 변수 AGENT_PRINCIPLES_PATH로 덮어쓸 수 있게 한다
test("성공: output과 모르는 규칙 ID를 돌려주고 output.json을 남긴다", ...);
//   assert.deepEqual(r.unknownRuleIds, ["없는규칙-9"]);  fs.existsSync(path.join(runDir, "output.json"))
test("자식 프로세스에 ANTHROPIC_API_KEY가 전달되지 않는다", ...);
//   process.env.ANTHROPIC_API_KEY = "x" 로 두고 실행 → r.output.hasKey === false
test("structured_output이 없으면 invalid_output", ...);
test("종료 코드 1이면 claude_unavailable이고 메시지에 stderr가 들어간다", ...);
test("실행 파일이 없으면 claude_unavailable", ...);          // command: "no-such-claude-binary"
test("시간 초과면 timeout", ...);                            // FAKE_MODE=slow, timeoutMs: 200
test("실행 중에 또 부르면 busy이고, 끝난 뒤에는 다시 실행된다", ...);
test("원칙 문서가 없으면 principles_missing", ...);
```

각 테스트는 `assert.rejects(..., (e: unknown) => e instanceof AgentError && e.code === "<코드>")` 형태로 쓴다.

- [ ] **Step 2: 실패 확인** — `cd client && npx tsx --test app/agent/principles.test.ts app/agent/claude.test.ts` → FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS. `npm run typecheck` 통과.
- [ ] **Step 5: 실제 실행 확인** — 일회용 스크립트로 실제 `claude`를 불러 `{ ruleIds: string[], summary: string }` 스키마로 "원칙 문서의 판단 순서를 한 문장으로 요약하고 근거 규칙 ID를 적어라"를 실행한다. 형식에 맞는 결과가 오고 `unknownRuleIds`가 비어 있는지, 소요 시간이 얼마인지 확인한다.
- [ ] **Step 6: 커밋** — `feat(agent): 원칙 문서 로드와 claude -p 실행기`

---

### Task 6: 키움 테마 소속 조회 (Task 0에서 API가 확인된 경우만)

**Files:**
- Create: `shared/themeGroups.ts`, `shared/themeGroups.test.ts`
- Modify: `shared/index.ts`, `shared/types.ts`

**Interfaces:**
- Consumes: Task 0에 기록된 API ID와 응답 형태
- Produces:

```ts
export type StockThemeIndex = Map<string, string[]>; // 종목코드 → 소속 테마 이름들
export function invertThemeMembers(groups: { name: string; stockCodes: string[] }[]): StockThemeIndex;
export function getStockThemeIndex(): Promise<StockThemeIndex>; // 같은 날짜(KST) 안에서는 메모리에 둔 것을 돌려준다
```

API가 없으면 이 Task를 건너뛰고, Task 7~9는 `getStockThemeIndex` 대신 빈 `Map`을 쓴다.

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
test("invertThemeMembers: 한 종목이 여러 테마에 속한다", () => {
  const idx = invertThemeMembers([
    { name: "보안", stockCodes: ["053800", "263860"] },
    { name: "양자암호", stockCodes: ["053800"] },
  ]);
  assert.deepEqual(idx.get("053800"), ["보안", "양자암호"]);
  assert.deepEqual(idx.get("263860"), ["보안"]);
  assert.equal(idx.get("000000"), undefined);
});
```

- [ ] **Step 2: 실패 확인** — `npx tsx --test shared/themeGroups.test.ts` → FAIL
- [ ] **Step 3: 구현** — 조회 호출 수가 많으면(테마마다 한 번) 호출 간격과 총 소요 시간을 Task 0 기록에 맞춰 조절한다.
- [ ] **Step 4: 통과 확인** — PASS. 실제 호출로 임의 종목 3개의 소속 테마를 출력해 확인한다.
- [ ] **Step 5: 커밋** — `feat: 키움 테마 소속 조회`

---

### Task 7: 매수 전 조언

**Files:**
- Create: `client/app/agent/schemas.ts`, `client/app/agent/prompts.ts`, `client/app/agent/latestBriefing.server.ts`, `client/app/agent/advice.server.ts`, `client/app/agent/advice.test.ts`, `client/app/routes/api/agent.advice.ts`, `client/app/routes/trade/hooks/useAgentAdvice.ts`, `client/app/routes/trade/components/AgentAdvicePanel.tsx`
- Modify: `client/app/routes.ts` (라우트 추가), `client/app/routes/trade/components/TradeConfirmModal.tsx` (패널 삽입)

**Interfaces:**
- Consumes: `getDailyChart`, `getMinuteChart` (Task 2), `summarize`, `dailyLevels`, `DAILY_MA_PERIODS`, `MINUTE_MA_PERIODS`, `getSessionZone` (Task 3), `renderChartPng` (Task 4), `createRunDir`, `runClaude`, `AgentError` (Task 5), `getStockThemeIndex` (Task 6), 기존 `getTopTradingValue`, `getCompositeIndex`, `prisma.theme`
- Produces:

```ts
// schemas.ts
export type Confidence = "상" | "중" | "하";
export type AdviceResult = {
  verdict: "적합" | "보류" | "부적합";
  technique: string;            // 없으면 "해당 기법 없음"
  reasons: string[];
  violated: string[];
  stop: string;                 // 손절 기준 가격과 근거
  targets: string[];            // 1차·2차 청산 기준
  checkYourself: string[];
  ruleIds: string[];
};
export const ADVICE_SCHEMA: Record<string, unknown>;
export type BriefingTheme = {
  name: string; strength: "강" | "중" | "약";
  stocks: { code: string; name: string; rank: number }[];
  limitUpCount: number; reason: string; confidence: Confidence; userRegistered: boolean;
};
export type BriefingResult = {
  marketState: "강세" | "중립" | "약세"; marketReason: string;
  leadingThemes: BriefingTheme[];
  timeZoneNote: string; cautions: string[]; checkYourself: string[]; ruleIds: string[];
};
export const BRIEFING_SCHEMA: Record<string, unknown>;
export type AgentResponse<T> = { result: T; unknownRuleIds: string[]; durationMs: number; at: string };
export type AgentErrorResponse = { error: string; code: AgentErrorCode | "kiwoom" | "bad_request" };

// latestBriefing.server.ts
export function setLatestBriefing(b: AgentResponse<BriefingResult>): void;
export function getLatestBriefing(maxAgeMs?: number): AgentResponse<BriefingResult> | null;

// advice.server.ts
export type AdviceContext = { /* Claude에 넘기는 수치. 아래 필드 */ };
export function buildAdviceContext(input: {
  code: string; name: string; zone: SessionZone;
  daily: Candle[]; min30: Candle[]; min3: Candle[];
  rankingItem: { rank: number; tradingValue: string; changeRate: string } | null;
  kiwoomThemes: string[];
  userThemes: { name: string; isLeader: boolean }[];
  index: { name: string; changeRate: number; upCount: number; downCount: number } | null;
  briefing: BriefingResult | null;
}): AdviceContext;
export function runAdvice(code: string): Promise<AgentResponse<AdviceResult>>;
```

`AdviceContext` 필드: `stock {code, name}`, `zone`, `daily {summary, levels}`, `min30 {summary}`, `min3 {summary}`, `ranking`(없으면 `null`), `themes {kiwoom, user, briefing}`(브리핑에 이 종목이 든 테마와 서열, 없으면 `null`), `index`, `charts`(이미지 파일명과 각 이미지가 무엇인지).
스키마의 모든 객체는 `additionalProperties: false`와 `required`를 갖춘다.

`runAdvice` 흐름: 종목명은 기존 종목 마스터(`fetchKoreanStockMaster`를 쓰는 `/api/stocks`의 로더가 하는 방식)에서 찾는다 → 일봉 300, 30분봉·3분봉은 가장 긴 분봉 이평을 계산할 수 있는 수만큼 조회 → 지표 → `createRunDir("advice")` → PNG 3장(`daily.png` 120봉, `min30.png`, `min3.png`) → `runClaude<AdviceResult>`. 키움 조회 실패는 그대로 던지고 라우트가 `kiwoom`으로 응답한다. 순위·테마·지수 조회 실패는 `null`/빈 값으로 진행한다.

`prompts.ts`의 조언 지시문에 넣을 요구:
- 원칙 문서만 기준으로 판단한다. 문서에 없는 기준을 만들지 않는다.
- 문서의 판단 순서를 따른다. 일봉을 먼저 보고 분봉을 본다.
- 수치(JSON)와 차트 이미지를 대조한다. 어긋나면 수치를 믿는다.
- 뉴스, 호가, 수급처럼 주어지지 않은 정보가 필요한 조건은 판단하지 말고 `checkYourself`에 넣는다.
- 속도 한계 기법("조건만")은 사전 조건 충족 여부만 말한다.
- 모든 판단에 근거 규칙 ID를 `ruleIds`에 넣는다.
- 손절·청산 기준은 원칙 문서의 방식(가격 기준)으로 구체적인 가격과 함께 적는다.
- 금지 조건에 하나라도 걸리면 `verdict`는 "부적합".

라우트 `POST /api/agent/advice`, 본문 `{ code: string }`:
- 6자리 숫자가 아니면 400 `bad_request`
- `AgentError`: `busy` 409, `timeout` 504, `claude_unavailable`·`principles_missing` 503, `invalid_output` 502
- 그 밖의 오류(키움) 502 `kiwoom`
- 성공 200 `AgentResponse<AdviceResult>`

화면:
- `useAgentAdvice(code)`: react-query `useMutation`. 실패 시 `AgentErrorResponse.error`를 메시지로 쓴다.
- `AgentAdvicePanel({ stockCode })`: "에이전트 조언 받기" 버튼. 실행 중에는 비활성화하고 경과 초를 보여 준다. 결과는 판정(적합 초록, 보류 노랑, 부적합 빨강), 기법, 이유, 걸린 금지 조건, 손절, 청산, 직접 확인, 근거 규칙 ID 순서. `unknownRuleIds`가 있으면 "원칙 문서에 없는 근거가 포함됐습니다: …" 경고. 맨 아래에 "본인 매매 원칙 문서를 기준으로 한 점검 결과이며 투자 권유가 아닙니다". 오류 코드별 문구: `busy` "다른 판단이 실행 중입니다", `claude_unavailable` "Claude Code를 실행하지 못했습니다. 이 PC에 설치·로그인돼 있는지 확인하세요", `timeout` "시간이 초과됐습니다", 그 외 "조언을 받지 못했습니다".
- `TradeConfirmModal`: `side === "buy"`일 때 체크리스트 `<ul>` 아래에 `<AgentAdvicePanel stockCode={stockCode} />`만 추가한다. `allChecked`, `handleConfirm`, 체크박스 로직은 바꾸지 않는다. 모달이 닫히면 조언 결과를 지운다.

- [ ] **Step 1: 실패하는 테스트 작성** (`advice.test.ts`)

```ts
test("buildAdviceContext: 순위에도 테마에도 없는 종목", () => {
  const ctx = buildAdviceContext({
    code: "123456", name: "테스트", zone: "2구간",
    daily: rising(300), min30: rising(600), min3: rising(600),
    rankingItem: null, kiwoomThemes: [], userThemes: [], index: null, briefing: null,
  });
  assert.equal(ctx.ranking, null);
  assert.deepEqual(ctx.themes, { kiwoom: [], user: [], briefing: null });
  assert.equal(ctx.index, null);
  assert.equal(ctx.daily.summary.alignment, "정배열");
});
test("buildAdviceContext: 브리핑에 든 종목이면 테마와 서열을 넣는다", () => {
  const briefing = briefingWith({ name: "보안", stocks: [{ code: "123456", name: "테스트", rank: 2 }] });
  const ctx = buildAdviceContext({ ...base, briefing });
  assert.deepEqual(ctx.themes.briefing, { name: "보안", rank: 2, strength: "강" });
});
test("buildAdviceContext: 신규 상장(일봉 5개)도 만들어진다", () => {
  const ctx = buildAdviceContext({ ...base, daily: rising(5) });
  assert.equal(ctx.daily.summary.ma[240], null);
});
test("ADVICE_SCHEMA: 최상위 required가 AdviceResult의 모든 필드를 포함한다", () => {
  assert.deepEqual(
    [...(ADVICE_SCHEMA.required as string[])].sort(),
    ["checkYourself", "reasons", "ruleIds", "stop", "targets", "technique", "verdict", "violated"],
  );
});
```

- [ ] **Step 2: 실패 확인** — `cd client && npx tsx --test app/agent/advice.test.ts` → FAIL
- [ ] **Step 3: 서버 쪽 구현** — `schemas.ts`(조언·브리핑 타입과 스키마), `prompts.ts`(조언 지시문), `latestBriefing.server.ts`, `advice.server.ts`, 라우트, `routes.ts`에 `route("api/agent/advice", "routes/api/agent.advice.ts")`
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS. `npm run typecheck` 통과.
- [ ] **Step 5: 화면 구현** — 훅, 패널, 모달 삽입
- [ ] **Step 6: 실제 확인** — `npm run dev`로 띄우고 브라우저에서 매수 확인 창을 열어 확인한다.
  - 조언 버튼 → 결과가 뜨고 소요 시간이 60초 이내인가
  - 근거 규칙 ID가 원칙 문서에 실제로 있는가(`unknownRuleIds` 비어 있음)
  - 조언을 받지 않은 상태, 실행 중, "부적합" 결과에서도 체크박스 세 개를 체크하면 주문 버튼이 활성화되는가
  - `docs/agent/runs/` 아래에 `input.json`, PNG 3장, `output.json`이 남는가
  - 버튼을 빠르게 두 번 눌러도 요청이 한 번만 가는가
- [ ] **Step 7: 커밋** — `feat(agent): 매수 전 조언`

---

### Task 8: 시황 브리핑

**Files:**
- Create: `client/app/agent/briefing.server.ts`, `client/app/agent/briefing.test.ts`, `client/app/routes/api/agent.briefing.ts`
- Modify: `client/app/agent/prompts.ts` (브리핑 지시문), `client/app/routes.ts`

**Interfaces:**
- Consumes: `BriefingResult`, `BRIEFING_SCHEMA`, `AgentResponse`, `setLatestBriefing` (Task 7), `runClaude`, `createRunDir` (Task 5), `getStockThemeIndex` (Task 6), `getSessionZone` (Task 3), 기존 `getTopTradingValue`, `getCompositeIndex`, `prisma.theme`
- Produces:

```ts
export const STRONG_MIN_TRADING_VALUE: number; // 원칙 문서 "오늘 강한 종목" 거래대금 하한
export const STRONG_MIN_CHANGE_RATE: number;   // 원칙 문서 "오늘 강한 종목" 등락률 하한
export type StrongStock = {
  code: string; name: string; rank: number;
  tradingValue: number; changeRate: number;
  kiwoomThemes: string[]; userThemes: string[];
};
export function pickStrongStocks(
  ranking: TopTradingValueItem[],
  themeIndex: StockThemeIndex,
  userThemes: { name: string; stocks: { stockCode: string }[] }[],
): StrongStock[];
export function runBriefing(): Promise<AgentResponse<BriefingResult>>;
```

`pickStrongStocks`: 순위 목록에서 두 하한을 모두 넘는 종목만 남기고, 순위 순서를 유지하며, 각 종목에 키움 소속 테마와 사용자 등록 테마 이름을 붙인다. `trde_prica`의 단위는 Task 0에서 확인한 것을 따른다.

`runBriefing`이 넘기는 수치: `zone`, 코스피·코스닥 종합지수(현재값, 등락률, 상승·하락·보합 수), 거래대금 상위 목록(순위, 이름, 거래대금, 등락률), `strongStocks`, 사용자 등록 테마 목록. 이미지 없음. 성공하면 `setLatestBriefing`을 부른다. 두 시장 지수 중 하나가 실패하면 그 시장만 `null`로 넘기고, 순위 조회가 실패하면 전체 실패.

브리핑 지시문에 넣을 요구(Task 7의 공통 요구에 더해):
- `strongStocks`를 같이 움직이는 종목끼리 테마로 묶는다. 묶는 근거는 공통 소속 테마와 회사에 대한 지식이다. 사용자 등록 테마에 속한 종목은 그 테마 이름을 쓰고 `userRegistered: true`.
- 한 종목만 있는 묶음은 테마로 치지 않는다.
- 테마 안에서 등락률과 거래대금으로 1·2·3등을 매긴다.
- 뉴스가 없으므로 "오늘의 재료"는 추정하지 말고, 묶은 근거가 약하면 `confidence`를 낮춘다.
- `checkYourself`에 항상 "오늘의 테마와 재료 확인: https://www.money-radar.co.kr/#/theme"를 넣는다.
- 시장 강약은 원칙 문서의 시장 판단 기준으로 정한다.
- `timeZoneNote`에는 현재 구간에서 원칙 문서가 유효하다고 한 매매 유형을 적는다. 구간이 "마감"이면 다음 거래일 준비 관점으로 적는다.

라우트 `POST /api/agent/briefing`: 본문 없음. 오류 매핑은 Task 7과 같다.

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
test("pickStrongStocks: 두 하한을 모두 넘는 종목만, 순위 순서대로", () => {
  const ranking = [
    item("000001", "가", STRONG_MIN_TRADING_VALUE * 2, STRONG_MIN_CHANGE_RATE + 1),
    item("000002", "나", STRONG_MIN_TRADING_VALUE * 2, STRONG_MIN_CHANGE_RATE - 1), // 등락률 미달
    item("000003", "다", STRONG_MIN_TRADING_VALUE / 2, STRONG_MIN_CHANGE_RATE + 5), // 거래대금 미달
    item("000004", "라", STRONG_MIN_TRADING_VALUE, STRONG_MIN_CHANGE_RATE),         // 경계값 포함
  ];
  const out = pickStrongStocks(ranking, new Map([["000001", ["보안", "양자암호"]]]), [
    { name: "내테마", stocks: [{ stockCode: "000004" }] },
  ]);
  assert.deepEqual(out.map(s => s.code), ["000001", "000004"]);
  assert.deepEqual(out[0].kiwoomThemes, ["보안", "양자암호"]);
  assert.deepEqual(out[0].userThemes, []);
  assert.deepEqual(out[1].userThemes, ["내테마"]);
  assert.equal(out[1].rank, 4);
});
test("pickStrongStocks: 하락 종목은 등락률이 커도 빠진다", () => {
  assert.deepEqual(pickStrongStocks([item("000001", "가", STRONG_MIN_TRADING_VALUE * 2, -20)], new Map(), []), []);
});
test("pickStrongStocks: 빈 순위는 빈 배열", () => {
  assert.deepEqual(pickStrongStocks([], new Map(), []), []);
});
```

`item`은 `TopTradingValueItem`을 만드는 테스트 도우미다(문자열 필드, `flu_rt`에 부호 접두).

- [ ] **Step 2: 실패 확인** — `cd client && npx tsx --test app/agent/briefing.test.ts` → FAIL
- [ ] **Step 3: 구현** — `briefing.server.ts`, 지시문, 라우트, `routes.ts` 등록
- [ ] **Step 4: 통과 확인** — PASS. `npm run typecheck` 통과.
- [ ] **Step 5: 실제 확인** — 일회용 스크립트 또는 `curl -X POST http://localhost:5173/api/agent/briefing`으로 실행한다. 소요 시간(60초 이내), 테마 묶음이 그럴듯한지, 머니레이더의 같은 시각 화면과 비교해 큰 차이가 있는지 본다. 차이가 크면 사용자에게 결과를 보여 주고 상의한다.
- [ ] **Step 6: 커밋** — `feat(agent): 시황 브리핑`

---

### Task 9: 종목 추천

**Files:**
- Create: `client/app/agent/recommend.server.ts`, `client/app/agent/recommend.test.ts`, `client/app/routes/api/agent.recommend.ts`
- Modify: `client/app/agent/schemas.ts` (추천 타입과 스키마), `client/app/agent/prompts.ts` (추천 지시문), `client/app/routes.ts`

**Interfaces:**
- Consumes: `getLatestBriefing`, `BriefingResult` (Task 7), `runBriefing` (Task 8), Task 2~5의 함수
- Produces:

```ts
// schemas.ts
export type RecommendPick = {
  code: string; name: string; technique: string; reasons: string[];
  entry: string; stop: string; targets: string[]; risks: string[];
  confidence: Confidence; ruleIds: string[];
};
export type RecommendResult = {
  picks: RecommendPick[];
  rejected: { code: string; name: string; reason: string }[];
  skipped: { code: string; name: string; reason: string }[]; // 차트 조회 실패로 판단하지 못한 후보 (코드가 채운다)
  noPickReason: string;          // picks가 비었을 때의 이유, 아니면 빈 문자열
  checkYourself: string[]; ruleIds: string[];
};
export const RECOMMEND_SCHEMA: Record<string, unknown>;

// recommend.server.ts
export const MAX_CANDIDATES = 8;
export const BRIEFING_MAX_AGE_MS = 10 * 60 * 1000;
export type Candidate = { code: string; name: string; theme: string | null; themeRank: number | null };
export function pickCandidates(
  briefing: BriefingResult,
  ranking: { code: string; name: string; tradingValue: number }[],
  minTradingValue: number,
): Candidate[];
export function runRecommend(): Promise<AgentResponse<RecommendResult>>;
```

`pickCandidates`: ① 브리핑 테마를 강 → 중 순으로 돌며 각 테마의 1·2등 종목을 넣는다(약 테마는 넣지 않는다). ② 남는 자리는 순위 목록에서 `minTradingValue` 이상인 종목을 순위대로 채운다(`theme: null`). ③ 중복 제거, 최대 `MAX_CANDIDATES`. `minTradingValue`는 현재 구간에 해당하는 원칙 문서의 시간대별 하한이다.

`runRecommend` 흐름: `getLatestBriefing(BRIEFING_MAX_AGE_MS)`가 없으면 `runBriefing()`을 먼저 실행한다(브리핑이 끝난 뒤 추천을 실행하므로 동시 실행 제한에 걸리지 않는다) → 후보 추리기 → 후보마다 일봉과 5분봉 조회, 지표, PNG 2장. 한 후보의 조회가 실패하면 그 후보를 `skipped`에 넣고 계속한다. 모든 후보가 실패하면 `kiwoom` 오류. → `runClaude<RecommendResult>`(시간 제한은 추천용 값) → 코드가 `skipped`를 결과에 합친다. 스키마에서 `skipped`는 Claude 출력에 포함하지 않는다.

추천 지시문에 넣을 요구(공통 요구에 더해):
- 후보마다 원칙 문서의 기법 중 해당하는 것이 있는지 본다. 없거나 금지 조건에 걸리면 `rejected`에 이유와 함께 넣는다.
- 조건에 맞는 종목이 없으면 `picks`를 비우고 `noPickReason`을 적는다. 억지로 채우지 않는다.
- 후발주는 추천하지 않는다.
- 현재 구간에서 유효하지 않은 기법은 쓰지 않는다.
- 모든 후보는 `picks`나 `rejected` 중 한 곳에 반드시 들어간다.

라우트 `POST /api/agent/recommend`: 본문 없음. 오류 매핑은 Task 7과 같다.

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
test("pickCandidates: 강한 테마의 1·2등을 먼저, 남는 자리는 순위로", () => {
  const briefing = briefingOf([
    theme("보안", "강", ["A1", "A2", "A3"]),
    theme("로봇", "중", ["B1"]),
    theme("화학", "약", ["C1", "C2"]),
  ]);
  const ranking = [rk("A1", 900), rk("Z1", 800), rk("C1", 700), rk("Z2", 10)];
  const out = pickCandidates(briefing, ranking, 100);
  assert.deepEqual(out.map(c => c.code), ["A1", "A2", "B1", "Z1", "C1"]);
  assert.deepEqual(out[0], { code: "A1", name: "A1", theme: "보안", themeRank: 1 });
  assert.equal(out[3].theme, null);
});
test("pickCandidates: 최대 8개", () => {
  const ranking = Array.from({ length: 20 }, (_, i) => rk(`R${i}`, 1000));
  assert.equal(pickCandidates(briefingOf([]), ranking, 100).length, 8);
});
test("pickCandidates: 테마도 순위도 비면 빈 배열", () => {
  assert.deepEqual(pickCandidates(briefingOf([]), [], 100), []);
});
```

`runRecommend`의 일부 실패 처리는 데이터 조회 함수를 인자로 받는 내부 함수로 분리해 테스트한다:

```ts
// recommend.server.ts
export function collectCandidateData(
  candidates: Candidate[],
  fetchCharts: (code: string) => Promise<{ daily: Candle[]; min5: Candle[] }>,
): Promise<{ ok: { candidate: Candidate; daily: Candle[]; min5: Candle[] }[]; skipped: { code: string; name: string; reason: string }[] }>;

test("collectCandidateData: 한 후보가 실패하면 그 후보만 skipped", async () => {
  const r = await collectCandidateData([cand("A1"), cand("A2")], async code => {
    if (code === "A2") throw new Error("Kiwoom API error [5]: 조회 실패");
    return { daily: rising(300), min5: rising(600) };
  });
  assert.deepEqual(r.ok.map(o => o.candidate.code), ["A1"]);
  assert.equal(r.skipped[0].code, "A2");
  assert.ok(r.skipped[0].reason.includes("조회 실패"));
});
```

- [ ] **Step 2: 실패 확인** — `cd client && npx tsx --test app/agent/recommend.test.ts` → FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — PASS. `npm run typecheck` 통과.
- [ ] **Step 5: 실제 확인** — `curl -X POST http://localhost:5173/api/agent/recommend`. 소요 시간을 잰다(브리핑 포함/제외 각각). 추천 단독이 120초를 넘으면 `MAX_CANDIDATES`를 줄여 다시 재고, 그래도 넘으면 사용자와 상의한다. 모든 후보가 `picks`·`rejected`·`skipped` 중 한 곳에 있는지 확인한다.
- [ ] **Step 6: 커밋** — `feat(agent): 종목 추천`

---

### Task 10: `/agent` 페이지

**Files:**
- Create: `client/app/routes/agent.tsx`, `client/app/routes/agent/hooks/useAgentRun.ts`
- Modify: `client/app/routes.ts` (`route("agent", "routes/agent.tsx")`)

**Interfaces:**
- Consumes: `POST /api/agent/briefing`, `POST /api/agent/recommend`, `AgentResponse`, `BriefingResult`, `RecommendResult`, `AgentErrorResponse` (타입만 import)
- Produces: 없음 (최종 화면)

화면 구성은 설계 문서의 `/agent` 스케치를 따른다.
- 버튼 두 개: "시황 브리핑 받기", "추천 종목 받기". 어느 하나가 실행 중이면 둘 다 비활성화하고 경과 초를 보여 준다. 추천 버튼 옆에 "10분 이내 브리핑이 없으면 브리핑부터 실행합니다" 안내.
- 브리핑 영역: 기준 시각과 구간, 시장 강약과 근거, 주도 테마(이름, 강약, 확신도, 1·2·3등, 상한가 수, 사용자 등록 표시), 지금 유효한 매매, 주의, 직접 확인(URL은 링크로), 근거 규칙 ID.
- 추천 영역: 종목별 카드(기법, 확신도, 이유, 진입, 손절, 청산, 위험, 근거), 탈락 목록, 판단하지 못한 후보 목록, `picks`가 비면 `noPickReason`.
- `unknownRuleIds` 경고와 "투자 권유가 아닙니다" 문구는 Task 7의 패널과 같은 문구를 쓴다. 오류 문구도 같다.
- 추천을 실행하면 서버가 브리핑을 새로 만들었을 수 있으므로, 추천 성공 뒤 화면의 브리핑이 비어 있으면 안내 문구만 둔다(브리핑 결과를 따로 다시 받아 오지 않는다).
- 결과는 페이지를 벗어나면 사라진다(서버에 보관하지 않는다).
- 스타일은 기존 `routes/themes.tsx`, `routes/guard.tsx`의 Tailwind 패턴을 따른다. 다른 페이지로 가는 내비게이션이 기존 화면에 있으면 같은 방식으로 `/agent` 링크를 추가하고, 없으면 추가하지 않는다.

- [ ] **Step 1: 구현** — 훅(`useAgentRun<T>(path)`: `useMutation` + 경과 초), 페이지, 라우트 등록
- [ ] **Step 2: 타입 검사** — `npm run typecheck` 통과
- [ ] **Step 3: 화면 확인** — `npm run dev` → `http://localhost:5173/agent`
  - 브리핑 버튼 → 결과 표시, 실행 중 두 버튼 비활성화
  - 추천 버튼 → 결과 표시
  - Claude Code를 못 찾는 상황을 만들어(일시적으로 `PATH`에서 제외하고 서버 재시작) 안내 문구가 뜨는지 확인
  - 좁은 화면에서 깨지지 않는지 확인
- [ ] **Step 4: 커밋** — `feat(agent): 에이전트 페이지`

---

### Task 11: 전체 확인과 문서

**Files:**
- Modify: `CLAUDE.md` (Architecture 절에 에이전트 구성 요소와 실행 조건 추가), `.env.development`·`.env.production`은 수정하지 않는다

- [ ] **Step 1: 전체 테스트** — 루트에서 `npx tsx --test shared/*.test.ts` , `cd client && npx tsx --test app/agent/*.test.ts app/guard/*.test.ts app/lib/*.test.ts app/shared/*.test.ts` → 전부 PASS. `npm run typecheck` 통과.
- [ ] **Step 2: 반목표 점검** — 다음을 직접 확인하고 결과를 적는다.
  - 조언 실패·"부적합"·실행 중에도 주문 버튼 동작이 바뀌지 않는다
  - 세 기능 결과의 `checkYourself`에 뉴스·호가·수급이 들어간다(판단에 쓰지 않았다는 표시)
  - 최근 실행 5건의 `unknownRuleIds`가 비어 있다
  - `git status`에 `docs/agent/` 아래 파일이 나타나지 않는다
  - `git grep -n ANTHROPIC_API_KEY` 결과가 `claude.server.ts`의 제거 코드와 테스트뿐이다
- [ ] **Step 3: 판단 품질 확인 (사용자와 함께)** — 사용자가 고른 실제 종목 5개 안팎으로 조언을 받고, 사용자가 자기 판단과 비교한다. 어긋난 사례는 원인을 나눈다: 원칙 문서가 틀렸다 / 지표나 차트가 틀렸다 / Claude가 잘못 읽었다. 앞의 둘은 고치고, 셋째는 지시문을 조정한다.
- [ ] **Step 4: CLAUDE.md 갱신** — `client/` 표에 `app/agent/*`와 `/agent` 라우트를 추가하고, "에이전트는 이 PC의 Claude Code 로그인에 의존한다, `ANTHROPIC_API_KEY`를 넣지 않는다, `docs/agent/`는 커밋하지 않는다"를 적는다. "No test runner is configured yet" 문장은 건드리지 않는다(이 계획의 범위 밖).
- [ ] **Step 5: 커밋** — `docs: 에이전트 구조와 실행 조건`
