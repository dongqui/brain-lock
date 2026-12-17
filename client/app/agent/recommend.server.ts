import path from "node:path";
import {
  getDailyChart,
  getMinuteChart,
  getPeriodChart,
  getTopTradingValue,
  type Candle,
} from "@brain-lock/kiwoom";
import {
  LONG_BARS,
  MONTHLY_COUNT,
  WEEKLY_COUNT,
  bareCode,
  compactSummary,
  inSequence,
  kstString,
} from "./advice.server";
import { minTradingValueAt, runBriefing } from "./briefing.server";
import { renderChartPng } from "./chartImage.server";
import { createRunDir, runClaude } from "./claude.server";
import {
  DAILY_MA_PERIODS,
  MINUTE_MA_PERIODS,
  MONTHLY_MA_PERIODS,
  WEEKLY_MA_PERIODS,
  dailyLevels,
  summarize,
} from "./indicators";
import { getLatestBriefing } from "./latestBriefing.server";
import { RECOMMEND_INSTRUCTION } from "./prompts";
import {
  RECOMMEND_SCHEMA,
  type AgentResponse,
  type BriefingResult,
  type CandidateNote,
  type RecommendResult,
} from "./schemas";
import { getSessionZone } from "./session";

export const MAX_CANDIDATES = 8;
export const BRIEFING_MAX_AGE_MS = 10 * 60 * 1000;

const PER_THEME = 2; // 테마마다 1·2등만 후보로
const DAILY_COUNT = 300;
const MINUTE_COUNT = 900;
const DAILY_BARS = 120;
const MINUTE_BARS = 150;
const SWING_LOOKBACK = 60;
const RECENT_DAILY = 5;
const TIMEOUT_MS = 300_000; // 후보 여러 개와 이미지 여러 장을 보므로 조언보다 길게

export type Candidate = {
  code: string;
  name: string;
  theme: string | null;
  themeRank: number | null;
};

type RankingRow = { code: string; name: string; tradingValue: number };

export function pickCandidates(
  briefing: BriefingResult,
  ranking: RankingRow[],
  minTradingValue: number
): Candidate[] {
  const fromThemes = (["강", "중"] as const).flatMap((strength) =>
    briefing.leadingThemes
      .filter((t) => t.strength === strength)
      .flatMap((t) =>
        [...t.stocks]
          .sort((a, b) => a.rank - b.rank)
          .slice(0, PER_THEME)
          .map((s): Candidate => ({ code: s.code, name: s.name, theme: t.name, themeRank: s.rank }))
      )
  );
  // 최근 며칠 주도였고 오늘은 쉬는 테마의 1·2등
  const fromRecent = briefing.recentThemes.flatMap((t) =>
    [...t.stocks]
      .sort((a, b) => a.rank - b.rank)
      .slice(0, PER_THEME)
      .map((s): Candidate => ({ code: s.code, name: s.name, theme: t.name, themeRank: s.rank }))
  );
  const fromRanking = ranking
    .filter((r) => r.tradingValue >= minTradingValue)
    .map((r): Candidate => ({ code: r.code, name: r.name, theme: null, themeRank: null }));

  const seen = new Set<string>();
  return [...fromThemes, ...fromRecent, ...fromRanking]
    .filter((c) => !seen.has(c.code) && seen.add(c.code))
    .slice(0, MAX_CANDIDATES);
}

type CandidateCharts = { daily: Candle[]; min5: Candle[] };
type FullCharts = CandidateCharts & { weekly: Candle[]; monthly: Candle[] };

const CANDIDATE_GAP_MS = 500; // 키움 초당 5건 한도
const CHART_GAP_MS = 250;

// 키움 조회 한도 때문에 후보를 하나씩, 간격을 두고 조회한다. 실패한 후보는 건너뛴다.
export async function collectCandidateData<T extends CandidateCharts>(
  candidates: Candidate[],
  fetchCharts: (code: string) => Promise<T>,
  gapMs: number
): Promise<{
  ok: ({ candidate: Candidate } & T)[];
  skipped: CandidateNote[];
}> {
  const ok: ({ candidate: Candidate } & T)[] = [];
  const skipped: CandidateNote[] = [];
  for (const [i, candidate] of candidates.entries()) {
    if (i > 0) await new Promise((resolve) => setTimeout(resolve, gapMs));
    try {
      const charts = await fetchCharts(candidate.code);
      if (charts.daily.length === 0 || charts.min5.length === 0) {
        throw new Error("봉 데이터가 없습니다");
      }
      ok.push({ candidate, ...charts });
    } catch (e) {
      skipped.push({
        code: candidate.code,
        name: candidate.name,
        reason: `차트 조회 실패: ${e instanceof Error ? e.message : String(e)}`,
      });
    }
  }
  return { ok, skipped };
}

async function fetchCharts(code: string): Promise<FullCharts> {
  const [monthly, weekly, daily, min5] = await inSequence(
    [
      () => getPeriodChart(code, "month", MONTHLY_COUNT),
      () => getPeriodChart(code, "week", WEEKLY_COUNT),
      () => getDailyChart(code, DAILY_COUNT),
      () => getMinuteChart(code, "5", MINUTE_COUNT),
    ],
    CHART_GAP_MS
  );
  return { monthly, weekly, daily, min5 };
}

export async function runRecommend(): Promise<AgentResponse<RecommendResult>> {
  // 브리핑과 추천은 같은 잠금(withAgentLock) 안에서 차례로 실행된다
  const briefing = getLatestBriefing(BRIEFING_MAX_AGE_MS) ?? (await runBriefing());

  const now = new Date();
  const ranking = (await getTopTradingValue()).trde_prica_upper.map((item, i) => ({
    code: bareCode(item.stk_cd),
    name: item.stk_nm,
    rank: i + 1,
    tradingValue: Number(item.trde_prica),
    changeRate: Number(item.flu_rt),
  }));

  const candidates = pickCandidates(briefing.result, ranking, minTradingValueAt(now));
  const { ok, skipped } = await collectCandidateData(candidates, fetchCharts, CANDIDATE_GAP_MS);
  if (candidates.length > 0 && ok.length === 0) {
    throw new Error(`후보 ${candidates.length}개의 차트를 모두 조회하지 못했습니다`);
  }

  const runDir = await createRunDir("recommend");
  const imagePaths: string[] = [];
  const candidateData = [];
  for (const { candidate, monthly, weekly, daily, min5 } of ok) {
    const weeklyPng = path.join(runDir, `${candidate.code}-weekly.png`);
    const dailyPng = path.join(runDir, `${candidate.code}-daily.png`);
    const min5Png = path.join(runDir, `${candidate.code}-min5.png`);
    await renderChartPng(weekly, { title: `${candidate.name} 주봉 (통합)`, maPeriods: WEEKLY_MA_PERIODS, bars: LONG_BARS, outPath: weeklyPng });
    await renderChartPng(daily, { title: `${candidate.name} 일봉 (통합)`, maPeriods: DAILY_MA_PERIODS, bars: DAILY_BARS, outPath: dailyPng });
    await renderChartPng(min5, { title: `${candidate.name} 5분봉 (통합)`, maPeriods: MINUTE_MA_PERIODS, bars: MINUTE_BARS, outPath: min5Png });
    imagePaths.push(weeklyPng, dailyPng, min5Png);

    const rank = ranking.find((r) => r.code === candidate.code);
    candidateData.push({
      candidate,
      ranking: rank ? { rank: rank.rank, tradingValue: rank.tradingValue, changeRate: rank.changeRate } : null,
      monthly: { summary: compactSummary(summarize(monthly, MONTHLY_MA_PERIODS, SWING_LOOKBACK)) },
      weekly: { summary: compactSummary(summarize(weekly, WEEKLY_MA_PERIODS, SWING_LOOKBACK)) },
      daily: {
        summary: compactSummary(summarize(daily, DAILY_MA_PERIODS, SWING_LOOKBACK)),
        levels: dailyLevels(daily),
        recent: daily.slice(-RECENT_DAILY),
      },
      min5: { summary: compactSummary(summarize(min5, MINUTE_MA_PERIODS, SWING_LOOKBACK)) },
      charts: [path.basename(weeklyPng), path.basename(dailyPng), path.basename(min5Png)],
    });
  }

  const { output, unknownRuleIds, durationMs } = await runClaude<Omit<RecommendResult, "skipped">>(
    {
      kind: "recommend",
      instruction: RECOMMEND_INSTRUCTION,
      data: {
        now: kstString(now),
        zone: getSessionZone(now),
        briefing: briefing.result,
        candidates: candidateData,
      },
      imagePaths,
      schema: RECOMMEND_SCHEMA,
      runDir,
    },
    { timeoutMs: TIMEOUT_MS }
  );

  return {
    result: { ...output, skipped },
    unknownRuleIds,
    durationMs,
    at: now.toISOString(),
  };
}
