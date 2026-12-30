import assert from "node:assert/strict";
import { test } from "node:test";
import { getTodayBriefing, setLatestBriefing } from "./latestBriefing.server";
import type { AgentResponse, BriefingResult } from "./schemas";

const result: BriefingResult = {
  marketState: "중립",
  marketReason: "",
  leadingThemes: [],
  recentThemes: [],
  timeZoneNote: "",
  cautions: [],
  checkYourself: [],
  ruleIds: [],
};
const briefingAt = (at: string): AgentResponse<BriefingResult> => ({
  result,
  unknownRuleIds: [],
  durationMs: 0,
  at,
});

test("같은 KST 날짜의 브리핑은 돌려준다", () => {
  setLatestBriefing(briefingAt("2026-12-14T00:30:00.000Z")); // KST 09:30
  assert.ok(getTodayBriefing(new Date("2026-12-14T06:00:00.000Z"))); // KST 15:00
});
test("어제 브리핑은 없는 것으로 본다", () => {
  setLatestBriefing(briefingAt("2026-12-14T06:00:00.000Z")); // KST 14일 15:00
  assert.equal(getTodayBriefing(new Date("2026-12-15T00:30:00.000Z")), null); // KST 15일 09:30
});
test("UTC 날짜는 같아도 KST 날짜가 다르면 없는 것으로 본다", () => {
  setLatestBriefing(briefingAt("2026-12-14T10:00:00.000Z")); // KST 14일 19:00
  assert.equal(getTodayBriefing(new Date("2026-12-14T23:30:00.000Z")), null); // KST 15일 08:30
});
