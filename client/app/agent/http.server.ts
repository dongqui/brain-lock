import { AgentError, withAgentLock, type AgentErrorCode } from "./claude.server";
import type { AgentErrorResponse, AgentResponse } from "./schemas";

const STATUS: Record<AgentErrorCode, number> = {
  busy: 409,
  timeout: 504,
  claude_unavailable: 503,
  principles_missing: 503,
  invalid_output: 502,
};

export function badRequest(message: string): Response {
  const body: AgentErrorResponse = { error: message, code: "bad_request" };
  return Response.json(body, { status: 400 });
}

// 판단 실행 결과를 응답으로 바꾼다. AgentError가 아닌 오류는 키움 조회 실패로 본다.
export async function agentResponse<T>(
  run: () => Promise<AgentResponse<T>>
): Promise<Response> {
  try {
    return Response.json(await withAgentLock(run));
  } catch (e) {
    const body: AgentErrorResponse =
      e instanceof AgentError
        ? { error: e.message, code: e.code }
        : { error: e instanceof Error ? e.message : "키움 조회에 실패했습니다", code: "kiwoom" };
    const status = e instanceof AgentError ? STATUS[e.code] : 502;
    return Response.json(body, { status });
  }
}
