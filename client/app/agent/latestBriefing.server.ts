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

const kstDate = (d: Date) =>
  new Date(d.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

// 오늘(KST) 만든 브리핑만. 서버를 밤새 켜 둬도 어제 테마를 오늘 것으로 쓰지 않는다.
export function getTodayBriefing(now: Date): AgentResponse<BriefingResult> | null {
  return latest && kstDate(new Date(latest.at)) === kstDate(now) ? latest : null;
}
