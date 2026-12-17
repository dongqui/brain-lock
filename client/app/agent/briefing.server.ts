import {
  getCompositeIndex,
  getDailyChart,
  getStockThemes,
  getTopTradingValue,
  type Candle,
  type IndustryTheme,
  type SectorMarketType,
  type StockThemeIndex,
  type TopTradingValueItem,
} from "@brain-lock/kiwoom";
import { prisma } from "../db.server";
import { bareCode, inSequence, kstString } from "./advice.server";
import { loadPreviousBriefings } from "./briefingHistory.server";
import { RUNS_DIR, createRunDir, runClaude } from "./claude.server";
import { setLatestBriefing } from "./latestBriefing.server";
import { BRIEFING_INSTRUCTION } from "./prompts";
import { BRIEFING_SCHEMA, type AgentResponse, type BriefingResult } from "./schemas";
import { getSessionZone } from "./session";

// "오늘 강한 종목" 등락률 하한(%). 원칙 문서에 수치가 없어 정한 임의값
export const STRONG_MIN_CHANGE_RATE = 5;

// 정규장 시작 후 경과 분 → 최소 거래대금(백만원). 큰 것부터.
const MIN_TRADING_VALUE_STEPS: [minutes: number, value: number][] = [
  [120, 100_000],
  [60, 50_000],
  [30, 30_000],
  [15, 20_000],
  [5, 10_000],
  [0, 5_000],
];
const AFTER_CLOSE_MIN_TRADING_VALUE = 200_000;

// 현재 시각에 "거래대금이 충분하다"고 볼 하한(백만원)
export function minTradingValueAt(now: Date): number {
  const zone = getSessionZone(now);
  // 자정~08시(장전)의 순위는 전일 하루치라 마감 기준으로 본다
  if (zone === "애프터" || zone === "마감" || zone === "장전") return AFTER_CLOSE_MIN_TRADING_VALUE;
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const sinceOpen = kst.getUTCHours() * 60 + kst.getUTCMinutes() - 9 * 60;
  const step = MIN_TRADING_VALUE_STEPS.find(([minutes]) => sinceOpen >= minutes);
  return step ? step[1] : MIN_TRADING_VALUE_STEPS[MIN_TRADING_VALUE_STEPS.length - 1][1];
}

const RECENT_DAYS = 5; // 강한 종목마다 직전 며칠을 같이 본다
const PREVIOUS_BRIEFING_DAYS = 3;
const MAX_HISTORY_STOCKS = 15; // 일봉을 조회할 강한 종목 수 상한(순위 순)
const HISTORY_GAP_MS = 250; // 키움 초당 5건 한도

export type DayMove = { date: string; changeRate: number; tradingValue: number | null };

// 마지막 봉(오늘)을 뺀 직전 days일의 등락률(%)과 거래대금(백만원)
export function recentDays(daily: Candle[], days: number): DayMove[] {
  return daily
    .slice(0, -1)
    .map((c, i) => ({ c, prev: daily[i - 1] }))
    .filter(({ prev }) => prev !== undefined)
    .slice(-days)
    .map(({ c, prev }) => ({
      date: c.time,
      changeRate: Math.round((c.close / prev.close - 1) * 10000) / 100,
      tradingValue: c.tradingValue ?? null,
    }));
}

export type StrongStock = {
  code: string;
  name: string;
  rank: number;
  tradingValue: number; // 백만원
  changeRate: number;
  kiwoomThemes: string[];
  userThemes: string[];
};

type UserTheme = { name: string; stocks: { stockCode: string }[] };

function toStock(item: TopTradingValueItem, index: number) {
  return {
    code: bareCode(item.stk_cd),
    name: item.stk_nm,
    rank: index + 1,
    tradingValue: Number(item.trde_prica),
    changeRate: Number(item.flu_rt),
  };
}

export function pickStrongStocks(
  ranking: TopTradingValueItem[],
  themeIndex: StockThemeIndex,
  userThemes: UserTheme[],
  minTradingValue: number
): StrongStock[] {
  return ranking
    .map(toStock)
    .filter((s) => s.tradingValue >= minTradingValue && s.changeRate >= STRONG_MIN_CHANGE_RATE)
    .map((s) => ({
      ...s,
      kiwoomThemes: themeIndex.get(s.code) ?? [],
      userThemes: userThemes
        .filter((t) => t.stocks.some((ts) => bareCode(ts.stockCode) === s.code))
        .map((t) => t.name),
    }));
}

function indexInfo(i: IndustryTheme) {
  return {
    name: i.name,
    index: i.index,
    changeRate: i.changeRate,
    upCount: i.upCount,
    downCount: i.downCount,
    flatCount: i.flatCount,
  };
}

const compositeOrNull = (market: SectorMarketType) =>
  getCompositeIndex(market).then(indexInfo).catch(() => null);

export async function runBriefing(): Promise<AgentResponse<BriefingResult>> {
  const now = new Date();
  // 순위 조회가 실패하면 브리핑 전체가 실패한다
  const [ranking, kospi, kosdaq, userThemes] = await Promise.all([
    getTopTradingValue().then((r) => r.trde_prica_upper),
    compositeOrNull("0"),
    compositeOrNull("1"),
    prisma.theme
      .findMany({ include: { stocks: { orderBy: { order: "asc" } } }, orderBy: { order: "asc" } })
      .catch(() => []),
  ]);

  const minTradingValue = minTradingValueAt(now);
  const strongCodes = pickStrongStocks(ranking, new Map(), [], minTradingValue).map((s) => s.code);
  const themeIndex = await getStockThemes(strongCodes);

  const strongStocks = pickStrongStocks(ranking, themeIndex, userThemes, minTradingValue);
  // 일봉 조회가 실패한 종목은 recentDays 없이 둔다
  const histories = await inSequence(
    strongStocks.slice(0, MAX_HISTORY_STOCKS).map(
      (s) => () => getDailyChart(s.code, RECENT_DAYS + 2).then((d) => recentDays(d, RECENT_DAYS)).catch(() => null)
    ),
    HISTORY_GAP_MS
  );
  const today = kstString(now).slice(0, 10).replaceAll("-", "");

  const data = {
    now: kstString(now),
    zone: getSessionZone(now),
    index: { kospi, kosdaq },
    minTradingValue,
    ranking: ranking.map(toStock),
    strongStocks: strongStocks.map((s, i) => ({ ...s, recentDays: histories[i] ?? null })),
    previousBriefings: await loadPreviousBriefings(RUNS_DIR, today, PREVIOUS_BRIEFING_DAYS),
    userThemes: userThemes.map((t) => ({
      name: t.name,
      stocks: t.stocks.map((s) => ({ code: bareCode(s.stockCode), name: s.stockName })),
    })),
  };

  const runDir = await createRunDir("briefing");
  const { output, unknownRuleIds, durationMs } = await runClaude<BriefingResult>({
    kind: "briefing",
    instruction: BRIEFING_INSTRUCTION,
    data,
    imagePaths: [],
    schema: BRIEFING_SCHEMA,
    runDir,
  });

  const response = { result: output, unknownRuleIds, durationMs, at: now.toISOString() };
  setLatestBriefing(response);
  return response;
}
