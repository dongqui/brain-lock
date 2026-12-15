import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { buildChartSvg, renderChartPng } from "./chartImage.server";
import { rising } from "./testCandles";

test("buildChartSvg: 봉 수만큼 캔들 몸통이 있고 범례에 이평 기간이 있다", () => {
  const svg = buildChartSvg(rising(100), { title: "테스트 일봉", maPeriods: [5, 20], bars: 60 });
  assert.equal((svg.match(/class="candle"/g) ?? []).length, 60);
  assert.ok(svg.includes("테스트 일봉"));
  assert.ok(svg.includes(">5<") && svg.includes(">20<"));
});

test("buildChartSvg: 봉이 bars보다 적으면 있는 만큼만 그린다", () => {
  const svg = buildChartSvg(rising(10), { title: "t", maPeriods: [5], bars: 60 });
  assert.equal((svg.match(/class="candle"/g) ?? []).length, 10);
});

test("buildChartSvg: 이평선은 화면 밖 앞쪽 봉까지 써서 첫 봉부터 그린다", () => {
  const svg = buildChartSvg(rising(100), { title: "t", maPeriods: [20], bars: 60 });
  const points = /class="ma" points="([^"]+)"/.exec(svg)?.[1].trim().split(" ") ?? [];
  assert.equal(points.length, 60);
});

test("buildChartSvg: 제목의 특수문자를 이스케이프한다", () => {
  const svg = buildChartSvg(rising(10), { title: "A&B <일봉>", maPeriods: [], bars: 10 });
  assert.ok(svg.includes("A&amp;B &lt;일봉&gt;"));
});

test("buildChartSvg: 빈 배열은 예외를 던진다", () => {
  assert.throws(() => buildChartSvg([], { title: "t", maPeriods: [], bars: 10 }));
});

test("renderChartPng: PNG 파일을 만든다", async () => {
  const out = path.join(os.tmpdir(), `chart-${Date.now()}.png`);
  await renderChartPng(rising(100), { title: "t", maPeriods: [5, 20], bars: 60, outPath: out });
  const head = (await fs.readFile(out)).subarray(0, 8);
  assert.deepEqual([...head], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  await fs.rm(out);
});
