import assert from "node:assert/strict";
import { test } from "node:test";
import { toDailyCandles, toMinuteCandles } from "./chart.js";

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

test("toDailyCandles: 일자를 time으로 쓰고 오래된 순으로 정렬한다", () => {
  const rows = [
    { cur_prc: "169100", open_pric: "170000", high_pric: "170100", low_pric: "168700", trde_qty: "1351373", trde_prica: "228682", dt: "20261216", pred_pre: "-2600", pred_pre_sig: "5" },
    { cur_prc: "-171700", open_pric: "+172000", high_pric: "+173000", low_pric: "-171000", trde_qty: "200", trde_prica: "34", dt: "20261215", pred_pre: "-100", pred_pre_sig: "5" },
  ];
  assert.deepEqual(toDailyCandles(rows), [
    { time: "20261215", open: 172000, high: 173000, low: 171000, close: 171700, volume: 200, tradingValue: 34 },
    { time: "20261216", open: 170000, high: 170100, low: 168700, close: 169100, volume: 1351373, tradingValue: 228682 },
  ]);
});

test("toDailyCandles: 빈 배열은 빈 배열", () => {
  assert.deepEqual(toDailyCandles([]), []);
});
