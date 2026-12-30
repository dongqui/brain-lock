import assert from "node:assert/strict";
import { test } from "node:test";
import { AgentError } from "./claude.server";
import { agentResponse, badRequest } from "./http.server";

const fail = (e: unknown) => agentResponse(() => Promise.reject(e));

test("성공은 200과 결과", async () => {
  const body = { result: { ruleIds: [] }, unknownRuleIds: [], durationMs: 1, at: "t" };
  const res = await agentResponse(() => Promise.resolve(body));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), body);
});
test("busy는 409", async () => assert.equal((await fail(new AgentError("busy", "b"))).status, 409));
test("timeout은 504", async () => assert.equal((await fail(new AgentError("timeout", "t"))).status, 504));
test("claude_unavailable은 503", async () =>
  assert.equal((await fail(new AgentError("claude_unavailable", "c"))).status, 503));
test("principles_missing은 503", async () =>
  assert.equal((await fail(new AgentError("principles_missing", "p"))).status, 503));
test("invalid_output은 502", async () =>
  assert.equal((await fail(new AgentError("invalid_output", "i"))).status, 502));
test("그 밖의 오류는 502 kiwoom", async () => {
  const res = await fail(new Error("키움 오류"));
  assert.equal(res.status, 502);
  assert.deepEqual(await res.json(), { error: "키움 오류", code: "kiwoom" });
});
test("badRequest는 400 bad_request", async () => {
  const res = badRequest("x");
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: "x", code: "bad_request" });
});
test("실행 중에 온 두 번째 요청은 수집을 시작하지 않고 409", async () => {
  let release = () => {};
  let secondStarted = false;
  const done = { result: {}, unknownRuleIds: [], durationMs: 0, at: "t" };
  const first = agentResponse(() => new Promise<typeof done>((r) => (release = () => r(done))));
  const second = await agentResponse(async () => {
    secondStarted = true;
    return { result: {}, unknownRuleIds: [], durationMs: 0, at: "t" };
  });
  assert.equal(second.status, 409);
  assert.equal(secondStarted, false);
  release();
  assert.equal((await first).status, 200);
});
