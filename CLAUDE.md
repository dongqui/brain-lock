# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

1. Think Before Coding
   Don't assume. Don't hide confusion. Surface tradeoffs.

Before implementing:

State your assumptions explicitly. If uncertain, ask.
If multiple interpretations exist, present them - don't pick silently.
If a simpler approach exists, say so. Push back when warranted.
If something is unclear, stop. Name what's confusing. Ask. 2. Simplicity First
Minimum code that solves the problem. Nothing speculative.

No features beyond what was asked.
No abstractions for single-use code.
No "flexibility" or "configurability" that wasn't requested.
No error handling for impossible scenarios.
If you write 200 lines and it could be 50, rewrite it.
Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

3. Surgical Changes
   Touch only what you must. Clean up only your own mess.

When editing existing code:

Don't "improve" adjacent code, comments, or formatting.
Don't refactor things that aren't broken.
Match existing style, even if you'd do it differently.
If you notice unrelated dead code, mention it - don't delete it.
When your changes create orphans:

Remove imports/variables/functions that YOUR changes made unused.
Don't remove pre-existing dead code unless asked.
The test: Every changed line should trace directly to the user's request.

4. Goal-Driven Execution
   Define success criteria. Loop until verified.

Transform tasks into verifiable goals:

"Add validation" → "Write tests for invalid inputs, then make them pass"
"Fix the bug" → "Write a test that reproduces it, then make it pass"
"Refactor X" → "Ensure tests pass before and after"
For multi-step tasks, state a brief plan:

1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
   Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

## Commands

```bash
# 루트에서 실행 (client + server 동시 기동)
npm run dev        # concurrently: client(5173) + server(8080)
npm run build      # client 프로덕션 빌드
npm run start      # concurrently: client serve + server

# 워크스페이스 직접 실행
npm run dev -w @brain-lock/client      # React Router dev server only
npm run dev -w @brain-lock/server      # Realtime WebSocket server only
npm run typecheck -w @brain-lock/client  # react-router typegen + tsc
```

No test runner is configured yet.

## TypeScript

- Never use `any` type. Use `unknown`, proper generics, or explicit interfaces instead.
- Always use strict mode (`"strict": true` is already set in each workspace's `tsconfig.json`).

## Architecture

**BrainLock** is a trading gatekeeper (뇌동매매 방지) — not an automated trading bot. It validates market conditions before allowing a stock order to execute, enforcing rule-based discipline to prevent impulsive trades.

### Stack

- **npm workspaces monorepo** — `shared/`, `client/`, `server/` 3개 패키지
- **React Router 7** (SSR enabled) — `client/` 패키지, routes는 `client/app/routes.ts`
- **React 19** + **TypeScript** + **TailwindCSS v4**
- **Vite** (`client/vite.config.ts`) — `@tailwindcss/vite` 플러그인, env는 repo root(`/`) 기준
- Path alias `~/*` → `./app/*` (`client/` 내부)

### Monorepo Structure

```
/
├── shared/          # @brain-lock/kiwoom — 키움 API 레이어 (서버 전용)
├── client/          # @brain-lock/client — React Router 7 SSR 앱
├── server/          # @brain-lock/server — 실시간 WebSocket 허브
├── .env             # 공통 시크릿 (KIWOOM_APP_KEY, KIWOOM_SECRET_KEY)
├── .env.development # KIWOOM_ENVIRONMENT=mock, VITE_ 설정
└── .env.production  # KIWOOM_ENVIRONMENT=production, VITE_ 설정
```

### `shared/` — `@brain-lock/kiwoom`

키움증권 API 레이어. `client/`와 `server/` 모두 이 패키지에 의존.

| File         | Purpose                                                                           |
| ------------ | --------------------------------------------------------------------------------- |
| `auth.ts`    | OAuth2 토큰 발급/갱신, 60초 버퍼 자동 리프레시, 중복 발급 방지                    |
| `client.ts`  | axios 기반 REST 래퍼, HTTP 상태 + 키움 return_code 검증                           |
| `env.ts`     | `process.env` 기반 환경변수 헬퍼 (`getKiwoomCredentials`, `getKiwoomEnvironment`) |
| `orders.ts`  | 매수/매도/정정/취소 주문                                                          |
| `ranking.ts` | 거래대금 상위 종목 조회                                                           |
| `socket.ts`  | Kiwoom WebSocket 클라이언트 — `createKiwoomSocket(environment?)` 팩토리           |
| `stocks.ts`  | 종목 마스터 조회 (코스피 + 코스닥)                                                |
| `chart.ts`   | 일봉·분봉·주봉·월봉·연봉 차트 조회 (통합 기준) — `getDailyChart`, `getMinuteChart`, `getPeriodChart` |
| `themeGroups.ts` | 종목의 키움 테마 소속 조회 — `getStockThemes`                                 |
| `types.ts`   | 모든 TypeScript 타입 정의                                                         |
| `index.ts`   | 배럴 익스포트                                                                     |

- Production REST: `https://api.kiwoom.com`
- Mock REST: `https://mockapi.kiwoom.com`
- WebSocket: `wss://api.kiwoom.com:10000/api/dostk/websocket`

### `server/` — `@brain-lock/server`

실시간 가격 스트리밍 전용 독립 서버. `tsx watch`로 구동.

| File                 | Purpose                                                                         |
| -------------------- | ------------------------------------------------------------------------------- |
| `src/index.ts`       | HTTP + WebSocket 서버 (`/realtime` 엔드포인트, `/health` 헬스체크), Origin 검증 |
| `src/realtimeHub.ts` | Kiwoom 소켓 단일 인스턴스 관리, 종목별 subscriber 멀티플렉싱, 자동 REG/REMOVE   |
| `src/loadEnv.ts`     | repo root의 `.env.{mode}` + `.env` 로드 (dotenv)                                |

**데이터 흐름**: 브라우저 WS → `server/` → Kiwoom WS (단일 공유 연결)  
브라우저가 구독/구독취소 메시지(`{ action, code }`)를 보내면 허브가 Kiwoom에 REG/REMOVE.

### `client/` — `@brain-lock/client`

| Path                                                | Purpose                                         |
| --------------------------------------------------- | ----------------------------------------------- |
| `app/root.tsx`                                      | HTML 셸, QueryClientProvider, 에러 바운더리     |
| `app/routes.ts`                                     | 라우트 설정                                     |
| `app/routes/trade.tsx`                              | 주문 폼 (종목 검색, 유형, 가격, 수량)           |
| `app/routes/api/stocks.ts`                          | `/api/stocks` — 종목 마스터 REST 엔드포인트     |
| `app/routes/trade/hooks/useRealtimePrice.ts`        | 브라우저 WebSocket으로 `server/`에 구독, 현재가 |
| `app/routes/trade/hooks/useRecentStocks.ts`         | localStorage 기반 최근 검색 종목 (최대 8개)     |
| `app/routes/trade/hooks/queries/useStockSearch.ts`  | react-query 기반 종목 이름/코드 검색            |
| `app/routes/trade/components/TradeConfirmModal.tsx` | 매수 전 체크리스트 모달                         |
| `app/shared/components/Modal.tsx`                   | 공통 모달 프리미티브                            |
| `app/shared/utils.ts`                               | 공통 유틸 (`parsePrice` 등)                     |
| `app/agent/claude.server.ts`                        | 이 PC의 Claude Code를 `claude -p`로 실행 (동시 1건) |
| `app/agent/principles.server.ts`                    | 원칙 문서(`docs/agent/principles.md`) 로드, 규칙 ID |
| `app/agent/indicators.ts`, `session.ts`             | 이평·배열·거래량 배수·고저점, 시간대 구간 판정  |
| `app/agent/chartImage.server.ts`                    | 봉차트 PNG 생성 (Claude가 읽는 이미지)          |
| `app/agent/advice.server.ts`                        | 매수 전 조언 — `POST /api/agent/advice`         |
| `app/agent/briefing.server.ts`                      | 시황 브리핑 — `POST /api/agent/briefing`        |
| `app/agent/briefingHistory.server.ts`               | 실행 기록에서 앞선 날의 브리핑(주도 테마) 로드  |
| `app/agent/recommend.server.ts`                     | 종목 추천 — `POST /api/agent/recommend`         |
| `app/routes/agent.tsx`                              | `/agent` — 브리핑·추천 화면                     |
| `app/routes/trade/components/AgentAdvicePanel.tsx`  | 매수 확인 창의 조언 패널 (주문을 막지 않음)     |

### 에이전트 (`client/app/agent/`)

원칙 문서를 기준으로 시황 브리핑, 종목 추천, 매수 전 조언을 한다. 코드가 키움 데이터(통합 KRX+NXT 기준)와 차트 이미지를 모아 넘기고, Claude가 정해진 형식의 JSON으로 답한다. 주문을 내거나 막지 않는다.

- 이 PC의 Claude Code 로그인(구독)에 의존한다. `claude auth login`이 되어 있어야 한다.
- `ANTHROPIC_API_KEY`를 `.env*`에 넣지 않는다. 있으면 구독이 아니라 API 요금으로 과금된다(자식 프로세스 환경에서도 제거한다).
- `docs/agent/`(원칙 문서, 강의 정리 노트, 실행 기록 `runs/`)는 커밋하지 않는다. 강의 문장을 코드나 커밋되는 문서에 옮기지 않는다.
- 종목코드는 6자리로 다루고, 키움 차트 조회 때만 `_AL`(통합) 접미를 붙인다(`shared/chart.ts`). 순위 응답의 `stk_cd`에는 접미가 붙어 온다. 신규 상장 종목은 `0091L0`처럼 영문 대문자가 섞인다.
- 긴 주기부터 본다. 조언에는 월봉·주봉·일봉·30분봉·3분봉 차트와 최근 10년 연봉을, 추천에는 후보마다 주봉·일봉·5분봉 차트와 주봉·월봉 수치를 넘긴다.
- 테마는 오늘 하루만 보지 않는다. 브리핑에 강한 종목의 직전 5거래일 등락·거래대금과 앞선 3일의 브리핑 기록(`docs/agent/runs/`)을 넘겨, 테마가 며칠째인지(`duration`)와 오늘 쉬는 최근 테마(`recentThemes`)를 받는다. 최근 테마의 1·2등도 추천 후보에 든다. 브리핑을 돌리지 않은 날의 테마는 알 수 없다.
- 키움 조회는 초당 5건 한도라 차트는 하나씩 간격을 두고 조회한다(`inSequence`).

### Environment Variables

```bash
# .env (repo root) — 절대 커밋 금지
KIWOOM_APP_KEY=...
KIWOOM_SECRET_KEY=...

# .env.development / .env.production (repo root)
KIWOOM_ENVIRONMENT=production         # 서버 전용 (process.env)
VITE_REALTIME_WS_URL=ws://localhost:8080/realtime  # 클라이언트 브라우저 WS URL
REALTIME_PORT=8080                         # server/ 리슨 포트 (기본값 8080)
REALTIME_ALLOWED_ORIGINS=http://localhost:5173,...  # server/ CORS
```

`client/vite.config.ts`는 `envDir`를 repo root로 설정하므로 `VITE_*` 변수가 모두 브라우저에 노출됨.  
`server/src/loadEnv.ts`는 dotenv로 repo root의 `.env.*`를 직접 로드.

### Planned (Not Yet Implemented)

- PostgreSQL + Prisma ORM
- Rule Engine: 테마 관리, 주도주 감지, 돌파 패턴 검증, PASS/BLOCK 로직
- Backtesting module

The Rule Engine is the core product differentiator — orders are blocked/delayed when market conditions fail validation rules defined by the user.
