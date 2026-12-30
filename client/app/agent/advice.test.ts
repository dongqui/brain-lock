import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAdviceContext, isStockCode } from "./advice.server";
import { ADVICE_SCHEMA, type BriefingResult, type BriefingTheme } from "./schemas";
import { rising } from "./testCandles";

const base: Parameters<typeof buildAdviceContext>[0] = {
  code: "123456",
  name: "테스트",
  now: new Date("2026-12-14T11:00:00+09:00"),
  daily: rising(300),
  weekly: rising(300),
  monthly: rising(240),
  yearly: rising(20),
  min30: rising(600),
  min3: rising(600),
  rankingItem: null,
  kiwoomThemes: [],
  userThemes: [],
  index: null,
  briefing: null,
};

function briefingWith(theme: Pick<BriefingTheme, "name" | "stocks">): BriefingResult {
  return {
    marketState: "강세",
    marketReason: "",
    leadingThemes: [
      { ...theme, strength: "강", duration: "", limitUpCount: 0, reason: "", confidence: "상", userRegistered: false },
    ],
    recentThemes: [],
    timeZoneNote: "",
    cautions: [],
    checkYourself: [],
    ruleIds: [],
  };
}

test("buildAdviceContext: 순위에도 테마에도 없는 종목", () => {
  const ctx = buildAdviceContext(base);
  assert.equal(ctx.ranking, null);
  assert.deepEqual(ctx.themes, { kiwoom: [], user: [], briefing: null });
  assert.equal(ctx.index, null);
  assert.equal(ctx.daily.summary.alignment, "정배열");
  assert.equal(ctx.zone, "2구간");
});

test("buildAdviceContext: 브리핑에 든 종목이면 테마와 서열을 넣는다", () => {
  const briefing = briefingWith({ name: "보안", stocks: [{ code: "123456", name: "테스트", rank: 2 }] });
  const ctx = buildAdviceContext({ ...base, briefing });
  assert.deepEqual(ctx.themes.briefing, { name: "보안", rank: 2, strength: "강" });
});

test("buildAdviceContext: 브리핑은 있지만 이 종목이 없으면 briefing은 null", () => {
  const briefing = briefingWith({ name: "보안", stocks: [{ code: "999999", name: "다른종목", rank: 1 }] });
  assert.equal(buildAdviceContext({ ...base, briefing }).themes.briefing, null);
});

test("buildAdviceContext: 신규 상장(일봉 5개)도 만들어진다", () => {
  const ctx = buildAdviceContext({ ...base, daily: rising(5) });
  assert.equal(ctx.daily.summary.ma[240], null);
  assert.equal(ctx.daily.recent.length, 5);
});

test("buildAdviceContext: 수치는 소수 둘째 자리까지만 남긴다", () => {
  const ctx = buildAdviceContext(base);
  const gap = ctx.daily.summary.gapPct[20];
  assert.ok(gap !== null && Number.isFinite(gap));
  assert.equal(gap, Math.round(gap * 100) / 100);
});

test("buildAdviceContext: JSON으로 직렬화해도 NaN·Infinity가 없다", () => {
  const json = JSON.stringify(buildAdviceContext({ ...base, daily: rising(2), min30: rising(1), min3: rising(1) }));
  assert.ok(!json.includes("NaN") && !json.includes("Infinity"));
});

test("ADVICE_SCHEMA: 최상위 required가 AdviceResult의 모든 필드를 포함한다", () => {
  assert.deepEqual(
    [...(ADVICE_SCHEMA.required as string[])].sort(),
    ["checkYourself", "reasons", "ruleIds", "stop", "targets", "technique", "verdict", "violated"]
  );
});

test("buildAdviceContext: 주봉·월봉 요약과 차트, 최근 10년 연봉을 넣는다", () => {
  const ctx = buildAdviceContext(base);
  assert.equal(ctx.weekly.summary.alignment, "정배열");
  assert.equal(ctx.monthly.summary.alignment, "정배열");
  assert.equal(ctx.yearly.length, 10);
  assert.deepEqual(
    ctx.charts.map((c) => c.file),
    ["monthly.png", "weekly.png", "daily.png", "min30.png", "min3.png"]
  );
});

test("buildAdviceContext: 신규 상장이라 주봉·월봉·연봉이 한두 개여도 만들어진다", () => {
  const ctx = buildAdviceContext({ ...base, weekly: rising(2), monthly: rising(1), yearly: rising(1) });
  assert.equal(ctx.weekly.summary.ma[5], null);
  assert.equal(ctx.yearly.length, 1);
});

test("isStockCode: 숫자 6자리와 영문 대문자가 섞인 6자리를 받는다", () => {
  assert.equal(isStockCode("053800"), true);
  assert.equal(isStockCode("0091L0"), true);
});

test("isStockCode: 길이가 다르거나 접미·소문자·다른 타입이면 거절한다", () => {
  for (const v of ["05380", "053800_AL", "0091l0", "", 53800, null]) assert.equal(isStockCode(v), false);
});
