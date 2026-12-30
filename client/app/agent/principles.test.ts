import assert from "node:assert/strict";
import { test } from "node:test";
import { extractRuleIds, unknownRuleIds } from "./principles.server";

test("extractRuleIds: 대괄호 ID만 뽑는다", () => {
  const ids = extractRuleIds("조건 [눌림목-3] 그리고 [대장주-12], [링크](x) 는 아님");
  assert.deepEqual([...ids].sort(), ["눌림목-3", "대장주-12"]);
});

test("unknownRuleIds", () => {
  assert.deepEqual(unknownRuleIds(["눌림목-3", "가짜-1"], new Set(["눌림목-3"])), ["가짜-1"]);
});
