import { kiwoomClient } from "./client.js";
import type {
  KiwoomResponseBase,
  StockDailyChartResponse,
  StockMinuteChartCandle,
  StockMinuteChartResponse,
  StockPeriodChartCandle,
} from "./types.js";

export type Candle = {
  time: string; // 일봉 "YYYYMMDD", 분봉 "YYYYMMDDHHmmss"
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  tradingValue?: number; // 일봉에만 있다. 백만원
};

export type MinuteScope = "1" | "3" | "5" | "10" | "15" | "30" | "45" | "60";

// 키움 가격 필드는 등락 부호(+/-)가 접두로 붙는다
const price = (v: string) => Math.abs(Number(v));

function toCandle(
  time: string,
  row: StockMinuteChartCandle | StockPeriodChartCandle
): Candle {
  return {
    time,
    open: price(row.open_pric),
    high: price(row.high_pric),
    low: price(row.low_pric),
    close: price(row.cur_prc),
    volume: Number(row.trde_qty),
  };
}

const byTime = (a: Candle, b: Candle) => a.time.localeCompare(b.time);

export function toMinuteCandles(rows: StockMinuteChartCandle[]): Candle[] {
  return rows.map((r) => toCandle(r.cntr_tm, r)).sort(byTime);
}

export function toDailyCandles(rows: StockPeriodChartCandle[]): Candle[] {
  return rows
    .map((r) => ({ ...toCandle(r.dt, r), tradingValue: Number(r.trde_prica) }))
    .sort(byTime);
}

// 통합(KRX+NXT) 차트 종목코드
const integrated = (code: string) => `${code}_AL`;

function todayKst(): string {
  return new Date(Date.now() + 9 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10)
    .replaceAll("-", "");
}

// 한 번 호출에 최대 600봉이 온다
export async function getDailyChart(
  code: string,
  count: number
): Promise<Candle[]> {
  const { data } = await kiwoomClient.post<StockDailyChartResponse>(
    "/api/dostk/chart",
    { stk_cd: integrated(code), base_dt: todayKst(), upd_stkpc_tp: "1" },
    { headers: { "api-id": "ka10081" } }
  );
  return toDailyCandles(data.stk_dt_pole_chart_qry ?? []).slice(-count);
}

// 한 번 호출에 최대 900봉이 온다
export async function getMinuteChart(
  code: string,
  scope: MinuteScope,
  count: number
): Promise<Candle[]> {
  const { data } = await kiwoomClient.post<StockMinuteChartResponse>(
    "/api/dostk/chart",
    { stk_cd: integrated(code), tic_scope: scope, upd_stkpc_tp: "1", base_dt: "" },
    { headers: { "api-id": "ka10080" } }
  );
  return toMinuteCandles(data.stk_min_pole_chart_qry ?? []).slice(-count);
}

export type ChartPeriod = "week" | "month" | "year";

const PERIOD_API = {
  week: { id: "ka10082", key: "stk_stk_pole_chart_qry" },
  month: { id: "ka10083", key: "stk_mth_pole_chart_qry" },
  year: { id: "ka10094", key: "stk_yr_pole_chart_qry" },
} as const;

type PeriodChartResponse = KiwoomResponseBase &
  Partial<Record<(typeof PERIOD_API)[ChartPeriod]["key"], StockPeriodChartCandle[]>>;

// 주봉·월봉·연봉. time은 그 기간의 첫 거래일이다
export async function getPeriodChart(
  code: string,
  period: ChartPeriod,
  count: number
): Promise<Candle[]> {
  const { id, key } = PERIOD_API[period];
  const { data } = await kiwoomClient.post<PeriodChartResponse>(
    "/api/dostk/chart",
    { stk_cd: integrated(code), base_dt: todayKst(), upd_stkpc_tp: "1" },
    { headers: { "api-id": id } }
  );
  return (data[key] ?? [])
    .map((r) => toCandle(r.dt, r))
    .sort(byTime)
    .slice(-count);
}
