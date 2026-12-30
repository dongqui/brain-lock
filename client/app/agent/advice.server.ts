import path from "node:path";
import {
  fetchKoreanStockMaster,
  getCompositeIndex,
  getDailyChart,
  getMinuteChart,
  getPeriodChart,
  getStockThemes,
  getTopTradingValue,
  type Candle,
} from "@brain-lock/kiwoom";
import { prisma } from "../db.server";
import { buildThemesResponse } from "../lib/themeScoring.server";
import { renderChartPng } from "./chartImage.server";
import { createRunDir, runClaude } from "./claude.server";
import {
  DAILY_MA_PERIODS,
  MINUTE_MA_PERIODS,
  MONTHLY_MA_PERIODS,
  WEEKLY_MA_PERIODS,
  dailyLevels,
  summarize,
  type DailyLevels,
  type IndicatorSummary,
} from "./indicators";
import { getTodayBriefing } from "./latestBriefing.server";
import { ADVICE_INSTRUCTION } from "./prompts";
import {
  ADVICE_SCHEMA,
  type AdviceResult,
  type AgentResponse,
  type BriefingResult,
} from "./schemas";
import { getSessionZone, type SessionZone } from "./session";

const DAILY_COUNT = 300;
const MINUTE_COUNT = 900; // 키움이 한 번에 주는 최대치. 가장 긴 분봉 이평(480)을 덮는다
const DAILY_BARS = 120;
const MINUTE_BARS = 150;
const SWING_LOOKBACK = 60;
const RECENT_DAILY = 5;
export const WEEKLY_COUNT = 300; // 키움이 한 번에 주는 최대치
export const MONTHLY_COUNT = 240;
export const LONG_BARS = 120;
const RECENT_YEARS = 10;
const CHART_GAP_MS = 250; // 키움 초당 5건 한도

// 신규 상장 종목은 "0091L0"처럼 영문이 섞인다
export const isStockCode = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9A-Z]{6}$/.test(v);

export type RankingInfo = { rank: number; tradingValue: string; changeRate: string };
export type IndexInfo = { name: string; changeRate: number; upCount: number; downCount: number };

export type AdviceContext = {
  stock: { code: string; name: string };
  now: string;
  zone: SessionZone;
  monthly: { summary: IndicatorSummary };
  weekly: { summary: IndicatorSummary };
  yearly: Candle[];
  daily: { summary: IndicatorSummary; levels: DailyLevels | null; recent: Candle[] };
  min30: { summary: IndicatorSummary };
  min3: { summary: IndicatorSummary };
  ranking: RankingInfo | null;
  themes: {
    kiwoom: string[];
    user: { name: string; isLeader: boolean }[];
    briefing: { name: string; rank: number; strength: string } | null;
  };
  index: IndexInfo | null;
  charts: { file: string; description: string }[];
};

const round2 = (v: number) => Math.round(v * 100) / 100;

function roundRecord(r: Record<number, number | null>): Record<number, number | null> {
  return Object.fromEntries(
    Object.entries(r).map(([k, v]) => [k, v === null ? null : round2(v)])
  );
}

// Claude에 넘길 때 긴 소수를 줄인다
export function compactSummary(s: IndicatorSummary): IndicatorSummary {
  return {
    ...s,
    ma: roundRecord(s.ma),
    gapPct: roundRecord(s.gapPct),
    volumeRatio: s.volumeRatio === null ? null : round2(s.volumeRatio),
    swing: s.swing && { ...s.swing, retracePct: round2(s.swing.retracePct) },
  };
}

export function kstString(now: Date): string {
  return new Date(now.getTime() + 9 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 16)
    .replace("T", " ");
}

function briefingThemeOf(briefing: BriefingResult | null, code: string) {
  for (const theme of briefing?.leadingThemes ?? []) {
    const stock = theme.stocks.find((s) => s.code === code);
    if (stock) return { name: theme.name, rank: stock.rank, strength: theme.strength };
  }
  return null;
}

export function buildAdviceContext(input: {
  code: string;
  name: string;
  now: Date;
  monthly: Candle[];
  weekly: Candle[];
  yearly: Candle[];
  daily: Candle[];
  min30: Candle[];
  min3: Candle[];
  rankingItem: RankingInfo | null;
  kiwoomThemes: string[];
  userThemes: { name: string; isLeader: boolean }[];
  index: IndexInfo | null;
  briefing: BriefingResult | null;
}): AdviceContext {
  return {
    stock: { code: input.code, name: input.name },
    now: kstString(input.now),
    zone: getSessionZone(input.now),
    monthly: { summary: compactSummary(summarize(input.monthly, MONTHLY_MA_PERIODS, SWING_LOOKBACK)) },
    weekly: { summary: compactSummary(summarize(input.weekly, WEEKLY_MA_PERIODS, SWING_LOOKBACK)) },
    yearly: input.yearly.slice(-RECENT_YEARS),
    daily: {
      summary: compactSummary(summarize(input.daily, DAILY_MA_PERIODS, SWING_LOOKBACK)),
      levels: dailyLevels(input.daily),
      recent: input.daily.slice(-RECENT_DAILY),
    },
    min30: { summary: compactSummary(summarize(input.min30, MINUTE_MA_PERIODS, SWING_LOOKBACK)) },
    min3: { summary: compactSummary(summarize(input.min3, MINUTE_MA_PERIODS, SWING_LOOKBACK)) },
    ranking: input.rankingItem,
    themes: {
      kiwoom: input.kiwoomThemes,
      user: input.userThemes,
      briefing: briefingThemeOf(input.briefing, input.code),
    },
    index: input.index,
    charts: [
      { file: "monthly.png", description: `월봉 최근 ${LONG_BARS}봉, 이평 ${MONTHLY_MA_PERIODS.join("·")}` },
      { file: "weekly.png", description: `주봉 최근 ${LONG_BARS}봉, 이평 ${WEEKLY_MA_PERIODS.join("·")}` },
      { file: "daily.png", description: `일봉 최근 ${DAILY_BARS}봉, 이평 ${DAILY_MA_PERIODS.join("·")}` },
      { file: "min30.png", description: `30분봉 최근 ${MINUTE_BARS}봉(통합), 이평 ${MINUTE_MA_PERIODS.join("·")}` },
      { file: "min3.png", description: `3분봉 최근 ${MINUTE_BARS}봉(통합), 이평 ${MINUTE_MA_PERIODS.join("·")}` },
    ],
  };
}

// 키움 순위의 종목코드에는 "_AL" 같은 거래소 접미가 붙는다
export const bareCode = (code: string) => code.slice(0, 6);

// 순위·사용자 테마·지수·키움 테마. 실패한 것은 빈 값으로 두고 진행한다.
async function loadMarketInfo(code: string) {
  const [master, ranking, userThemeRows, kiwoomThemes] = await Promise.all([
    fetchKoreanStockMaster().catch(() => []),
    getTopTradingValue()
      .then((r) => r.trde_prica_upper.map((item) => ({ ...item, stk_cd: bareCode(item.stk_cd) })))
      .catch(() => []),
    prisma.theme
      .findMany({ include: { stocks: { orderBy: { order: "asc" } } }, orderBy: { order: "asc" } })
      .catch(() => []),
    getStockThemes([code]).then((idx) => idx.get(code) ?? []),
  ]);

  const stock = master.find((s) => s.code === code);
  const index = stock?.market
    ? await getCompositeIndex(stock.market)
        .then((i) => ({ name: i.name, changeRate: i.changeRate, upCount: i.upCount, downCount: i.downCount }))
        .catch(() => null)
    : null;

  const rankIndex = ranking.findIndex((r) => r.stk_cd === code);
  const rankingItem: RankingInfo | null =
    rankIndex < 0
      ? null
      : {
          rank: rankIndex + 1,
          tradingValue: ranking[rankIndex].trde_prica,
          changeRate: ranking[rankIndex].flu_rt,
        };

  const userThemes = buildThemesResponse(userThemeRows, ranking)
    .themes.flatMap((t) => t.stocks.map((s) => ({ theme: t.name, ...s })))
    .filter((s) => bareCode(s.stockCode) === code)
    .map((s) => ({ name: s.theme, isLeader: s.isLeader }));

  return { name: stock?.name ?? code, index, rankingItem, userThemes, kiwoomThemes };
}

// 키움 조회를 하나씩, 간격을 두고 실행한다
export async function inSequence<T>(tasks: (() => Promise<T>)[], gapMs: number): Promise<T[]> {
  const out: T[] = [];
  for (const [i, task] of tasks.entries()) {
    if (i > 0) await new Promise((resolve) => setTimeout(resolve, gapMs));
    out.push(await task());
  }
  return out;
}

export async function runAdvice(
  code: string,
  signal?: AbortSignal
): Promise<AgentResponse<AdviceResult>> {
  const now = new Date();
  const info = await loadMarketInfo(code);
  // 차트 조회 실패는 그대로 던진다(조언에는 차트가 모두 필요하다). 한도 때문에 하나씩 조회한다
  const [monthly, weekly, yearly, daily, min30, min3] = await inSequence(
    [
      () => getPeriodChart(code, "month", MONTHLY_COUNT),
      () => getPeriodChart(code, "week", WEEKLY_COUNT),
      () => getPeriodChart(code, "year", RECENT_YEARS),
      () => getDailyChart(code, DAILY_COUNT),
      () => getMinuteChart(code, "30", MINUTE_COUNT),
      () => getMinuteChart(code, "3", MINUTE_COUNT),
    ],
    CHART_GAP_MS
  );

  const context = buildAdviceContext({
    code,
    name: info.name,
    now,
    monthly,
    weekly,
    yearly,
    daily,
    min30,
    min3,
    rankingItem: info.rankingItem,
    kiwoomThemes: info.kiwoomThemes,
    userThemes: info.userThemes,
    index: info.index,
    briefing: getTodayBriefing(now)?.result ?? null,
  });

  const runDir = await createRunDir("advice");
  const png = (file: string) => path.join(runDir, file);
  await Promise.all([
    renderChartPng(monthly, { title: `${info.name} 월봉 (통합)`, maPeriods: MONTHLY_MA_PERIODS, bars: LONG_BARS, outPath: png("monthly.png") }),
    renderChartPng(weekly, { title: `${info.name} 주봉 (통합)`, maPeriods: WEEKLY_MA_PERIODS, bars: LONG_BARS, outPath: png("weekly.png") }),
    renderChartPng(daily, { title: `${info.name} 일봉 (통합)`, maPeriods: DAILY_MA_PERIODS, bars: DAILY_BARS, outPath: png("daily.png") }),
    renderChartPng(min30, { title: `${info.name} 30분봉 (통합)`, maPeriods: MINUTE_MA_PERIODS, bars: MINUTE_BARS, outPath: png("min30.png") }),
    renderChartPng(min3, { title: `${info.name} 3분봉 (통합)`, maPeriods: MINUTE_MA_PERIODS, bars: MINUTE_BARS, outPath: png("min3.png") }),
  ]);

  const { output, unknownRuleIds, durationMs } = await runClaude<AdviceResult>({
    kind: "advice",
    instruction: ADVICE_INSTRUCTION,
    data: context,
    imagePaths: context.charts.map((c) => png(c.file)),
    schema: ADVICE_SCHEMA,
    runDir,
  }, { signal });
  return { result: output, unknownRuleIds, durationMs, at: now.toISOString() };
}
