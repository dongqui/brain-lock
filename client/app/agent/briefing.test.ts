import assert from "node:assert/strict";
import { test } from "node:test";
import type { TopTradingValueItem } from "@brain-lock/kiwoom";
import type { Candle } from "@brain-lock/kiwoom";
import { STRONG_MIN_CHANGE_RATE, minTradingValueAt, pickStrongStocks, recentDays } from "./briefing.server";

const MIN = 10_000;

function item(code: string, name: string, tradingValue: number, changeRate: number): TopTradingValueItem {
  return {
    stk_cd: `${code}_AL`,
    now_rank: "0",
    pred_rank: "0",
    stk_nm: name,
    cur_prc: "+1000",
    pred_pre_sig: "2",
    pred_pre: "0",
    flu_rt: `${changeRate >= 0 ? "+" : ""}${changeRate}`,
    sel_bid: "0",
    buy_bid: "0",
    now_trde_qty: "0",
    pred_trde_qty: "0",
    trde_prica: String(tradingValue),
  };
}

const kst = (iso: string) => new Date(`${iso}+09:00`);

test("pickStrongStocks: 두 하한을 모두 넘는 종목만, 순위 순서대로", () => {
  const ranking = [
    item("000001", "가", MIN * 2, STRONG_MIN_CHANGE_RATE + 1),
    item("000002", "나", MIN * 2, STRONG_MIN_CHANGE_RATE - 1), // 등락률 미달
    item("000003", "다", MIN / 2, STRONG_MIN_CHANGE_RATE + 5), // 거래대금 미달
    item("000004", "라", MIN, STRONG_MIN_CHANGE_RATE), // 경계값 포함
  ];
  const out = pickStrongStocks(ranking, new Map([["000001", ["보안", "양자암호"]]]), [
    { name: "내테마", stocks: [{ stockCode: "000004" }] },
  ], MIN);
  assert.deepEqual(out.map((s) => s.code), ["000001", "000004"]);
  assert.deepEqual(out[0].kiwoomThemes, ["보안", "양자암호"]);
  assert.deepEqual(out[0].userThemes, []);
  assert.deepEqual(out[1].userThemes, ["내테마"]);
  assert.equal(out[1].rank, 4);
  assert.equal(out[0].tradingValue, MIN * 2);
});

test("pickStrongStocks: 하락 종목은 등락률이 커도 빠진다", () => {
  assert.deepEqual(pickStrongStocks([item("000001", "가", MIN * 2, -20)], new Map(), [], MIN), []);
});

test("pickStrongStocks: 빈 순위는 빈 배열", () => {
  assert.deepEqual(pickStrongStocks([], new Map(), [], MIN), []);
});

test("minTradingValueAt: 장 시작 직후 50억(백만원 단위)", () =>
  assert.equal(minTradingValueAt(kst("2026-12-14T09:00:00")), 5_000));
test("minTradingValueAt: 5분 후 100억", () =>
  assert.equal(minTradingValueAt(kst("2026-12-14T09:05:00")), 10_000));
test("minTradingValueAt: 29분은 아직 200억", () =>
  assert.equal(minTradingValueAt(kst("2026-12-14T09:29:00")), 20_000));
test("minTradingValueAt: 1시간 후 500억", () =>
  assert.equal(minTradingValueAt(kst("2026-12-14T10:00:00")), 50_000));
test("minTradingValueAt: 2시간 후부터 장중 1,000억", () =>
  assert.equal(minTradingValueAt(kst("2026-12-14T14:00:00")), 100_000));
test("minTradingValueAt: 정규장 마감 후 2,000억", () =>
  assert.equal(minTradingValueAt(kst("2026-12-14T15:30:00")), 200_000));
test("minTradingValueAt: 주말은 마감 기준", () =>
  assert.equal(minTradingValueAt(kst("2026-12-12T10:00:00")), 200_000));
test("minTradingValueAt: 정규장 전(프리)은 장 시작 기준", () =>
  assert.equal(minTradingValueAt(kst("2026-12-14T08:30:00")), 5_000));
test("minTradingValueAt: 자정 넘은 장전은 전일 마감 기준", () =>
  assert.equal(minTradingValueAt(kst("2026-12-15T07:00:00")), 200_000));

const day = (time: string, close: number, tradingValue: number): Candle => ({
  time, open: close, high: close, low: close, close, volume: 1, tradingValue,
});

test("recentDays: 오늘 봉을 빼고 직전 N일의 등락률과 거래대금", () => {
  const daily = [day("20261211", 100, 10), day("20261214", 110, 20), day("20261215", 99, 30), day("20261216", 120, 40)];
  assert.deepEqual(recentDays(daily, 2), [
    { date: "20261214", changeRate: 10, tradingValue: 20 },
    { date: "20261215", changeRate: -10, tradingValue: 30 },
  ]);
});

test("recentDays: 전일 종가가 없는 상장 첫날은 뺀다", () => {
  const daily = [day("20261211", 100, 10), day("20261214", 130, 20), day("20261215", 169, 30)];
  assert.deepEqual(recentDays(daily, 5), [{ date: "20261214", changeRate: 30, tradingValue: 20 }]);
});

test("recentDays: 봉이 하나뿐이거나 없으면 빈 배열", () => {
  assert.deepEqual(recentDays([day("20261216", 100, 1)], 5), []);
  assert.deepEqual(recentDays([], 5), []);
});
