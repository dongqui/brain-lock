import type { Candle } from "@brain-lock/kiwoom";

export const DAILY_MA_PERIODS = [3, 5, 10, 20, 33, 45, 60, 120, 240] as const;
// 통합(KRX+NXT) 분봉 차트에서 보는 이평 기간
export const MINUTE_MA_PERIODS: readonly number[] = [5, 10, 20, 40, 120, 240, 480];
// 주봉·월봉 이평 기간. 원칙 문서에 수치가 없어 정한 임의값
export const WEEKLY_MA_PERIODS = [5, 10, 20, 60, 120] as const;
export const MONTHLY_MA_PERIODS = [5, 10, 20, 60] as const;
// 수렴 판정 폭(%). 원칙 문서에 수치가 없어 정한 임의값
export const CONVERGE_PCT = 3;

const VOLUME_LOOKBACK = 20;

export type Alignment = "정배열" | "역배열" | "혼조";

export type IndicatorSummary = {
  lastClose: number;
  ma: Record<number, number | null>;
  gapPct: Record<number, number | null>;
  alignment: Alignment | null;
  converged: boolean | null;
  volumeRatio: number | null;
  swing: { high: number; low: number; retracePct: number } | null;
};

export function sma(values: number[], period: number): (number | null)[] {
  let sum = 0;
  return values.map((v, i) => {
    sum += v;
    if (i >= period) sum -= values[i - period];
    return i >= period - 1 ? sum / period : null;
  });
}

function alignmentOf(values: number[]): Alignment | null {
  if (values.length < 3) return null;
  const pairs = values.slice(1).map((v, i) => v - values[i]);
  if (pairs.every((d) => d < 0)) return "정배열";
  if (pairs.every((d) => d > 0)) return "역배열";
  return "혼조";
}

function swingOf(
  candles: Candle[],
  lookback: number
): IndicatorSummary["swing"] {
  const recent = candles.slice(-lookback);
  let highIdx = 0;
  recent.forEach((c, i) => {
    if (c.high > recent[highIdx].high) highIdx = i;
  });
  if (highIdx === 0) return null;
  const high = recent[highIdx].high;
  const low = Math.min(...recent.slice(0, highIdx).map((c) => c.low));
  if (high === low) return null;
  const lastClose = recent[recent.length - 1].close;
  return { high, low, retracePct: ((high - lastClose) / (high - low)) * 100 };
}

export function summarize(
  candles: Candle[],
  periods: readonly number[],
  swingLookback: number
): IndicatorSummary {
  if (candles.length === 0) throw new Error("봉 데이터가 없습니다");

  const closes = candles.map((c) => c.close);
  const lastClose = closes[closes.length - 1];

  const ma: Record<number, number | null> = {};
  const gapPct: Record<number, number | null> = {};
  for (const p of periods) {
    const value = sma(closes, p)[closes.length - 1];
    ma[p] = value;
    gapPct[p] = value === null ? null : ((lastClose - value) / value) * 100;
  }

  // 기간 오름차순으로 계산 가능한 이평만
  const available = [...periods]
    .sort((a, b) => a - b)
    .map((p) => ma[p])
    .filter((v): v is number => v !== null);

  const shortest = available.slice(0, 3);
  const converged =
    shortest.length < 3
      ? null
      : ((Math.max(...shortest) - Math.min(...shortest)) / lastClose) * 100 <=
        CONVERGE_PCT;

  const prev = candles.slice(-VOLUME_LOOKBACK - 1, -1);
  const avgVolume = prev.reduce((s, c) => s + c.volume, 0) / prev.length;
  const volumeRatio =
    prev.length < VOLUME_LOOKBACK || avgVolume === 0
      ? null
      : candles[candles.length - 1].volume / avgVolume;

  return {
    lastClose,
    ma,
    gapPct,
    alignment: alignmentOf(available),
    converged,
    volumeRatio,
    swing: swingOf(candles, swingLookback),
  };
}

export type DailyLevels = {
  prevHigh: number;
  prevLow: number;
  prevClose: number;
  high60: number;
  high250: number | null;
  isNewHigh60: boolean;
  isNewHigh250: boolean | null;
};

// 마지막 봉을 오늘로 보고, 그 이전 봉들과 비교한다
export function dailyLevels(daily: Candle[]): DailyLevels | null {
  if (daily.length < 2) return null;
  const today = daily[daily.length - 1];
  const before = daily.slice(0, -1);
  const prev = before[before.length - 1];
  const maxHigh = (n: number) => Math.max(...before.slice(-n).map((c) => c.high));
  const high60 = maxHigh(60);
  const high250 = before.length >= 250 ? maxHigh(250) : null;
  return {
    prevHigh: prev.high,
    prevLow: prev.low,
    prevClose: prev.close,
    high60,
    high250,
    isNewHigh60: today.high >= high60,
    isNewHigh250: high250 === null ? null : today.high >= high250,
  };
}
