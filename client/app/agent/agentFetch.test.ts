import assert from "node:assert/strict";
import { test } from "node:test";
import { AgentRequestError, agentErrorMessage } from "./agentFetch";

test("busy는 정해진 문구", () =>
  assert.equal(agentErrorMessage(new AgentRequestError("busy", "x"), "기본"), "다른 판단이 실행 중입니다"));
test("kiwoom은 서버가 준 원인을 보여 준다", () =>
  assert.equal(agentErrorMessage(new AgentRequestError("kiwoom", "키움 오류 [5]"), "기본"), "키움 조회 실패: 키움 오류 [5]"));
test("invalid_output은 서버 문구를 보여 준다", () =>
  assert.equal(
    agentErrorMessage(new AgentRequestError("invalid_output", "Claude가 형식에 맞는 결과를 내지 않았습니다"), "기본"),
    "Claude가 형식에 맞는 결과를 내지 않았습니다"
  ));
test("claude_unavailable은 안내 문구 뒤에 원인을 붙인다", () => {
  const msg = agentErrorMessage(new AgentRequestError("claude_unavailable", "claude 실행 실패: Not logged in"), "기본");
  assert.ok(msg.startsWith("Claude Code를 실행하지 못했습니다"));
  assert.ok(msg.endsWith("(claude 실행 실패: Not logged in)"));
});
test("알 수 없는 오류는 기본 문구", () =>
  assert.equal(agentErrorMessage(new TypeError("Failed to fetch"), "기본"), "기본"));
