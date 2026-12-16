import type { AgentErrorResponse, AgentResponse } from "./schemas";

export class AgentRequestError extends Error {
  code: AgentErrorResponse["code"] | "unknown";
  constructor(code: AgentRequestError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

const MESSAGES: Partial<Record<AgentRequestError["code"], string>> = {
  busy: "다른 판단이 실행 중입니다",
  claude_unavailable:
    "Claude Code를 실행하지 못했습니다. 이 PC에 설치·로그인돼 있는지 확인하세요",
  timeout: "시간이 초과됐습니다",
  principles_missing: "원칙 문서(docs/agent/principles.md)가 없습니다",
};

export function agentErrorMessage(error: unknown, fallback: string): string {
  const code = error instanceof AgentRequestError ? error.code : "unknown";
  return MESSAGES[code] ?? fallback;
}

export async function postAgent<T>(
  path: string,
  body: unknown = {}
): Promise<AgentResponse<T>> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as AgentErrorResponse | null;
    throw new AgentRequestError(err?.code ?? "unknown", err?.error ?? "요청에 실패했습니다");
  }
  return res.json();
}
