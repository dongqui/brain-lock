import { useMutation } from "@tanstack/react-query";
import { postAgent } from "~/agent/agentFetch";
import type { AdviceResult } from "~/agent/schemas";

export function useAgentAdvice(code: string) {
  return useMutation({
    mutationFn: () => postAgent<AdviceResult>("/api/agent/advice", { code }),
  });
}
