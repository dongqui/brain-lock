import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_CANDIDATES, collectCandidateData, pickCandidates, type Candidate } from "./recommend.server";
import { RECOMMEND_SCHEMA, type BriefingResult, type BriefingTheme } from "./schemas";
import { rising } from "./testCandles";

function theme(name: string, strength: BriefingTheme["strength"], codes: string[]): BriefingTheme {
  return {
    name,
    strength,
    duration: "",
    stocks: codes.map((code, i) => ({ code, name: code, rank: i + 1 })),
    limitUpCount: 0,
    reason: "",
    confidence: "상",
    userRegistered: false,
  };
}

function briefingOf(
  leadingThemes: BriefingTheme[],
  recentThemes: BriefingResult["recentThemes"] = []
): BriefingResult {
  return {
    marketState: "강세",
    marketReason: "",
    leadingThemes,
    recentThemes,
    timeZoneNote: "",
    cautions: [],
    checkYourself: [],
    ruleIds: [],
  };
}

const rk = (code: string, tradingValue: number) => ({ code, name: code, tradingValue });
const cand = (code: string): Candidate => ({ code, name: code, theme: null, themeRank: null });

test("pickCandidates: 강한 테마의 1·2등을 먼저, 남는 자리는 순위로", () => {
  const briefing = briefingOf([
    theme("로봇", "중", ["B1"]),
    theme("보안", "강", ["A1", "A2", "A3"]),
    theme("화학", "약", ["C1", "C2"]),
  ]);
  const ranking = [rk("A1", 900), rk("Z1", 800), rk("C1", 700), rk("Z2", 10)];
  const out = pickCandidates(briefing, ranking, 100);
  assert.deepEqual(out.map((c) => c.code), ["A1", "A2", "B1", "Z1", "C1"]);
  assert.deepEqual(out[0], { code: "A1", name: "A1", theme: "보안", themeRank: 1 });
  assert.equal(out[3].theme, null);
});

test("pickCandidates: 테마 안의 순서가 아니라 rank 값으로 1·2등을 고른다", () => {
  const t = theme("보안", "강", ["A3", "A1", "A2"]);
  t.stocks = [
    { code: "A3", name: "A3", rank: 3 },
    { code: "A1", name: "A1", rank: 1 },
    { code: "A2", name: "A2", rank: 2 },
  ];
  assert.deepEqual(pickCandidates(briefingOf([t]), [], 100).map((c) => c.code), ["A1", "A2"]);
});

test("pickCandidates: 최대 8개", () => {
  const ranking = Array.from({ length: 20 }, (_, i) => rk(`R${i}`, 1000));
  assert.equal(pickCandidates(briefingOf([]), ranking, 100).length, MAX_CANDIDATES);
  assert.equal(MAX_CANDIDATES, 8);
});

test("pickCandidates: 테마도 순위도 비면 빈 배열", () => {
  assert.deepEqual(pickCandidates(briefingOf([]), [], 100), []);
});

test("collectCandidateData: 한 후보가 실패하면 그 후보만 skipped", async () => {
  const r = await collectCandidateData([cand("A1"), cand("A2")], async (code) => {
    if (code === "A2") throw new Error("Kiwoom API error [5]: 조회 실패");
    return { daily: rising(300), min5: rising(600) };
  }, 0);
  assert.deepEqual(r.ok.map((o) => o.candidate.code), ["A1"]);
  assert.equal(r.skipped[0].code, "A2");
  assert.ok(r.skipped[0].reason.includes("조회 실패"));
});

test("collectCandidateData: 봉이 하나도 없는 후보도 skipped", async () => {
  const r = await collectCandidateData([cand("A1")], async () => ({ daily: [], min5: [] }), 0);
  assert.equal(r.ok.length, 0);
  assert.equal(r.skipped[0].code, "A1");
});

test("collectCandidateData: 후보 사이에 간격을 둔다 (키움 호출 한도)", async () => {
  const starts: number[] = [];
  await collectCandidateData(
    [cand("A1"), cand("A2"), cand("A3")],
    async () => {
      starts.push(Date.now());
      return { daily: rising(300), min5: rising(600) };
    },
    40
  );
  assert.ok(starts[1] - starts[0] >= 35, `gap ${starts[1] - starts[0]}ms`);
  assert.ok(starts[2] - starts[1] >= 35, `gap ${starts[2] - starts[1]}ms`);
});

test("RECOMMEND_SCHEMA: Claude 출력에 skipped는 없다", () => {
  assert.deepEqual(
    [...(RECOMMEND_SCHEMA.required as string[])].sort(),
    ["checkYourself", "noPickReason", "picks", "rejected", "ruleIds"]
  );
});

test("pickCandidates: 최근 며칠 주도였던 테마의 1·2등은 오늘 테마 다음, 순위 앞에 온다", () => {
  const recent = [
    { name: "원전", lastLedDate: "20261216", stocks: [{ code: "N1", name: "N1", rank: 1 }, { code: "N2", name: "N2", rank: 2 }, { code: "N3", name: "N3", rank: 3 }], note: "" },
  ];
  const out = pickCandidates(briefingOf([theme("보안", "강", ["A1"])], recent), [rk("Z1", 900)], 100);
  assert.deepEqual(out.map((c) => c.code), ["A1", "N1", "N2", "Z1"]);
  assert.deepEqual(out[1], { code: "N1", name: "N1", theme: "원전", themeRank: 1 });
});
