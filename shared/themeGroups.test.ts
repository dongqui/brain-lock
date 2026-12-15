import assert from "node:assert/strict";
import { test } from "node:test";
import { createThemeLookup } from "./themeGroups.js";

const DAY1 = () => "20261216";

test("종목마다 소속 테마 이름을 돌려준다", async () => {
  const lookup = createThemeLookup(async (code) => (code === "053800" ? ["보안", "양자암호"] : ["게임"]), DAY1, 0);
  const idx = await lookup(["053800", "112040"]);
  assert.deepEqual(idx.get("053800"), ["보안", "양자암호"]);
  assert.deepEqual(idx.get("112040"), ["게임"]);
  assert.equal(idx.get("000000"), undefined);
});

test("같은 날에는 같은 종목을 다시 조회하지 않는다", async () => {
  const calls: string[] = [];
  const lookup = createThemeLookup(async (code) => (calls.push(code), ["보안"]), DAY1, 0);
  await lookup(["053800"]);
  await lookup(["053800", "112040"]);
  assert.deepEqual(calls, ["053800", "112040"]);
});

test("날짜가 바뀌면 다시 조회한다", async () => {
  let day = "20261216";
  const calls: string[] = [];
  const lookup = createThemeLookup(async (code) => (calls.push(code), ["보안"]), () => day, 0);
  await lookup(["053800"]);
  day = "20261217";
  await lookup(["053800"]);
  assert.equal(calls.length, 2);
});

test("한 종목 조회가 실패해도 나머지는 돌려주고, 실패한 종목은 다음에 다시 조회한다", async () => {
  let fail = true;
  const lookup = createThemeLookup(
    async (code) => {
      if (code === "053800" && fail) throw new Error("kiwoom");
      return ["게임"];
    },
    DAY1,
    0
  );
  const first = await lookup(["053800", "112040"]);
  assert.equal(first.get("053800"), undefined);
  assert.deepEqual(first.get("112040"), ["게임"]);
  fail = false;
  assert.deepEqual((await lookup(["053800"])).get("053800"), ["게임"]);
});

test("테마가 없는 종목은 빈 배열", async () => {
  const lookup = createThemeLookup(async () => [], DAY1, 0);
  assert.deepEqual((await lookup(["053800"])).get("053800"), []);
});
