import { useMutation } from "@tanstack/react-query";
import { postAgent } from "~/agent/agentFetch";

// 본문 없는 판단 실행(브리핑, 추천)
export function useAgentRun<T>(path: string) {
  return useMutation({ mutationFn: () => postAgent<T>(path) });
}
