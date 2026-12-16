import type { AgentResponse, BriefingResult } from "./schemas";

let latest: AgentResponse<BriefingResult> | null = null;

export function setLatestBriefing(b: AgentResponse<BriefingResult>): void {
  latest = b;
}

// maxAgeMs를 주면 그보다 오래된 브리핑은 없는 것으로 본다
export function getLatestBriefing(
  maxAgeMs?: number
): AgentResponse<BriefingResult> | null {
  if (!latest) return null;
  if (maxAgeMs !== undefined && Date.now() - Date.parse(latest.at) > maxAgeMs) {
    return null;
  }
  return latest;
}
