import type { AgentErrorResponse, AgentResponse } from "./schemas";

export class AgentRequestError extends Error {
  code: AgentErrorResponse["code"] | "unknown";
  constructor(code: AgentRequestError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

const UNAVAILABLE =
  "Claude Code를 실행하지 못했습니다. 이 PC에 설치·로그인돼 있는지 확인하세요";

// 원인을 구분해 보여 준다. 서버가 준 문구가 있으면 그것을 쓴다.
export function agentErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof AgentRequestError)) return fallback;
  switch (error.code) {
    case "busy":
      return "다른 판단이 실행 중입니다";
    case "timeout":
      return "시간이 초과됐습니다";
    case "claude_unavailable":
      return `${UNAVAILABLE} (${error.message})`;
    case "kiwoom":
      return `키움 조회 실패: ${error.message}`;
    case "unknown":
      return fallback;
    default:
      return error.message;
  }
}

export async function postAgent<T>(
  path: string,
  body: unknown = {},
  signal?: AbortSignal
): Promise<AgentResponse<T>> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as AgentErrorResponse | null;
    throw new AgentRequestError(err?.code ?? "unknown", err?.error ?? "요청에 실패했습니다");
  }
  return res.json();
}
