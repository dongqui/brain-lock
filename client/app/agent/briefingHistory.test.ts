import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { loadPreviousBriefings } from "./briefingHistory.server";

async function runsWith(runs: Record<string, string | null>): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "runs-"));
  for (const [name, output] of Object.entries(runs)) {
    await fs.mkdir(path.join(dir, name));
    if (output !== null) await fs.writeFile(path.join(dir, name, "output.json"), output);
  }
  return dir;
}

const briefing = (theme: string) =>
  JSON.stringify({
    marketState: "강세",
    marketReason: "길어서 넘기지 않는 글",
    leadingThemes: [
      { name: theme, strength: "강", stocks: [{ code: "000001", name: "가", rank: 1 }], reason: "넘기지 않는 글" },
    ],
  });

test("loadPreviousBriefings: 날짜마다 마지막 브리핑만, 오래된 날부터", async () => {
  const dir = await runsWith({
    "20261215-090000-briefing": briefing("아침"),
    "20261215-150000-briefing": briefing("오후"),
    "20261216-100000-briefing": briefing("어제"),
    "20261216-110000-advice": briefing("조언"),
  });
  assert.deepEqual(await loadPreviousBriefings(dir, "20261217", 3), [
    { date: "20261215", marketState: "강세", leadingThemes: [{ name: "오후", strength: "강", stocks: [{ code: "000001", name: "가", rank: 1 }] }] },
    { date: "20261216", marketState: "강세", leadingThemes: [{ name: "어제", strength: "강", stocks: [{ code: "000001", name: "가", rank: 1 }] }] },
  ]);
});

test("loadPreviousBriefings: 오늘 것은 빼고 최근 N일만", async () => {
  const dir = await runsWith({
    "20261214-090000-briefing": briefing("가"),
    "20261215-090000-briefing": briefing("나"),
    "20261216-090000-briefing": briefing("다"),
    "20261217-090000-briefing": briefing("오늘"),
  });
  const out = await loadPreviousBriefings(dir, "20261217", 2);
  assert.deepEqual(out.map((b) => b.date), ["20261215", "20261216"]);
});

test("loadPreviousBriefings: 결과가 없거나 깨진 실행은 그날의 앞선 실행으로 대신한다", async () => {
  const dir = await runsWith({
    "20261216-090000-briefing": briefing("성공"),
    "20261216-100000-briefing": null,
    "20261216-110000-briefing": "{깨짐",
  });
  const out = await loadPreviousBriefings(dir, "20261217", 3);
  assert.equal(out[0].leadingThemes[0].name, "성공");
});

test("loadPreviousBriefings: 기록 폴더가 없으면 빈 배열", async () => {
  assert.deepEqual(await loadPreviousBriefings(path.join(os.tmpdir(), "no-such-runs-dir"), "20261217", 3), []);
});
