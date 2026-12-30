import { useEffect, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { postAgent } from "~/agent/agentFetch";
import type { AdviceResult } from "~/agent/schemas";

// 확인 창이 닫히면 진행 중인 요청을 취소해 서버의 Claude 실행도 멈춘다
export function useAgentAdvice(code: string) {
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  return useMutation({
    mutationFn: () => {
      controller.current = new AbortController();
      return postAgent<AdviceResult>("/api/agent/advice", { code }, controller.current.signal);
    },
  });
}
