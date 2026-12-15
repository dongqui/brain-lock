import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, test } from "node:test";
import { AgentError, runClaude, type AgentErrorCode, type ClaudeRequest } from "./claude.server";

const FAKE = path.join(import.meta.dirname, "fixtures", "fake-claude.mjs");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "agent-claude-"));
const principlesPath = path.join(tmp, "principles.md");
fs.writeFileSync(principlesPath, "## 눌림목\n[눌림목-1] 테스트 규칙\n");

type FakeOutput = { ruleIds: string[]; hasKey: boolean; promptLength: number };

let runSeq = 0;
function request(): ClaudeRequest {
  const runDir = path.join(tmp, `run-${runSeq++}`);
  fs.mkdirSync(runDir);
  return {
    kind: "advice",
    instruction: "지시문",
    data: { code: "005930" },
    imagePaths: [],
    schema: { type: "object" },
    runDir,
  };
}

const fake = (timeoutMs?: number) => ({ command: process.execPath, args: [FAKE], timeoutMs });
const hasCode = (code: AgentErrorCode) => (e: unknown) => e instanceof AgentError && e.code === code;

beforeEach(() => {
  process.env.AGENT_PRINCIPLES_PATH = principlesPath;
  process.env.FAKE_MODE = "ok";
  delete process.env.ANTHROPIC_API_KEY;
});
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

test("성공: output과 모르는 규칙 ID를 돌려주고 input.json·output.json을 남긴다", async () => {
  const req = request();
  const r = await runClaude<FakeOutput>(req, fake());
  assert.deepEqual(r.output.ruleIds, ["눌림목-1", "없는규칙-9"]);
  assert.deepEqual(r.unknownRuleIds, ["없는규칙-9"]);
  assert.ok(fs.existsSync(path.join(req.runDir, "input.json")));
  assert.ok(fs.existsSync(path.join(req.runDir, "output.json")));
});

test("프롬프트에 원칙 문서와 지시문이 stdin으로 전달된다", async () => {
  const r = await runClaude<FakeOutput>(request(), fake());
  assert.ok(r.output.promptLength > "## 눌림목\n[눌림목-1] 테스트 규칙\n".length);
});

test("자식 프로세스에 ANTHROPIC_API_KEY가 전달되지 않는다", async () => {
  process.env.ANTHROPIC_API_KEY = "x";
  const r = await runClaude<FakeOutput>(request(), fake());
  assert.equal(r.output.hasKey, false);
});

test("structured_output이 없으면 invalid_output", async () => {
  process.env.FAKE_MODE = "nostruct";
  await assert.rejects(runClaude(request(), fake()), hasCode("invalid_output"));
});

test("종료 코드 1이면 claude_unavailable이고 메시지에 stderr가 들어간다", async () => {
  process.env.FAKE_MODE = "fail";
  await assert.rejects(
    runClaude(request(), fake()),
    (e: unknown) => e instanceof AgentError && e.code === "claude_unavailable" && e.message.includes("not logged in")
  );
});

test("실행 파일이 없으면 claude_unavailable", async () => {
  await assert.rejects(
    runClaude(request(), { command: "no-such-claude-binary", args: [] }),
    hasCode("claude_unavailable")
  );
});

test("시간 초과면 timeout", async () => {
  process.env.FAKE_MODE = "slow";
  await assert.rejects(runClaude(request(), fake(200)), hasCode("timeout"));
});

test("실행 중에 또 부르면 busy이고, 끝난 뒤에는 다시 실행된다", async () => {
  const first = runClaude<FakeOutput>(request(), fake());
  await assert.rejects(runClaude(request(), fake()), hasCode("busy"));
  await first;
  const again = await runClaude<FakeOutput>(request(), fake());
  assert.equal(again.output.hasKey, false);
});

test("실패한 뒤에도 실행 중 상태가 풀린다", async () => {
  process.env.FAKE_MODE = "fail";
  await assert.rejects(runClaude(request(), fake()), hasCode("claude_unavailable"));
  process.env.FAKE_MODE = "ok";
  await runClaude<FakeOutput>(request(), fake());
});

test("원칙 문서가 없으면 principles_missing", async () => {
  process.env.AGENT_PRINCIPLES_PATH = path.join(tmp, "none.md");
  await assert.rejects(runClaude(request(), fake()), hasCode("principles_missing"));
});
