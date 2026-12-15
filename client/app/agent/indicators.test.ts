import assert from "node:assert/strict";
import { test } from "node:test";
import { DAILY_MA_PERIODS, dailyLevels, sma, summarize } from "./indicators";
import { falling, flat, rising, swingCandles, withLastVolume } from "./testCandles";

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
  assert.ok(Object.values(s.ma).every((v) => v === null || Number.isFinite(v)));
  assert.equal(s.volumeRatio, null);
});
test("summarize: 꾸준히 오른 봉은 정배열", () => {
  assert.equal(summarize(rising(300), DAILY_MA_PERIODS, 60).alignment, "정배열");
});
test("summarize: 꾸준히 내린 봉은 역배열", () => {
  assert.equal(summarize(falling(300), DAILY_MA_PERIODS, 60).alignment, "역배열");
});
test("summarize: 이평이 3개 미만이면 배열은 null", () => {
  assert.equal(summarize(flat(4, 1000), DAILY_MA_PERIODS, 60).alignment, null);
});
test("summarize: 가격이 같으면 수렴", () => {
  assert.equal(summarize(flat(30, 1000), DAILY_MA_PERIODS, 60).converged, true);
});
test("summarize: 거래량 배수", () => {
  assert.equal(
    summarize(withLastVolume(flat(21, 1000), 300), DAILY_MA_PERIODS, 60).volumeRatio,
    3
  );
});
test("summarize: 되돌림 50%", () => {
  assert.equal(
    summarize(swingCandles(1000, 2000, 1500), DAILY_MA_PERIODS, 60).swing?.retracePct,
    50
  );
});
test("summarize: 고점과 저점이 같으면 swing은 null", () => {
  assert.equal(summarize(flat(10, 1000), DAILY_MA_PERIODS, 60).swing, null);
});
test("summarize: 빈 배열은 예외를 던진다", () => {
  assert.throws(() => summarize([], DAILY_MA_PERIODS, 60));
});
test("dailyLevels: 봉 1개면 null", () => {
  assert.equal(dailyLevels(flat(1, 1000)), null);
});
test("dailyLevels: 전일 값과 신고가", () => {
  const l = dailyLevels(rising(100));
  assert.equal(l?.prevClose, 1000 + 98 * 10);
  assert.equal(l?.isNewHigh60, true);
  assert.equal(l?.high250, null);
  assert.equal(l?.isNewHigh250, null);
});
