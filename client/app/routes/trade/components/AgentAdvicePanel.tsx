import { agentErrorMessage } from "~/agent/agentFetch";
import { Lines, ResultFooter, Section } from "~/agent/AgentResultParts";
import type { AdviceResult } from "~/agent/schemas";
import { useElapsedSeconds } from "~/agent/useElapsedSeconds";
import { useAgentAdvice } from "~/routes/trade/hooks/useAgentAdvice";

const VERDICT_COLOR: Record<AdviceResult["verdict"], string> = {
  적합: "text-green-400 border-green-700",
  보류: "text-yellow-400 border-yellow-700",
  부적합: "text-red-400 border-red-700",
};

export function AgentAdvicePanel({ stockCode }: { stockCode: string }) {
  const advice = useAgentAdvice(stockCode);
  const elapsed = useElapsedSeconds(advice.isPending);
  const data = advice.data;

  return (
    <div className="mt-4 pt-4 border-t border-gray-700 space-y-3">
      <button
        type="button"
        onClick={() => advice.mutate()}
        disabled={advice.isPending}
        className="w-full py-2 rounded-lg border border-gray-600 text-sm text-gray-200 hover:bg-gray-800 disabled:text-gray-500 disabled:cursor-not-allowed transition-colors"
      >
        {advice.isPending ? `판단 중... ${elapsed}초` : "에이전트 조언 받기"}
      </button>

      {advice.isError && (
        <p className="text-sm text-red-400">
          {agentErrorMessage(advice.error, "조언을 받지 못했습니다")}
        </p>
      )}

      {data && (
        <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
          <p
            className={`inline-block px-2 py-0.5 rounded border text-sm font-bold ${VERDICT_COLOR[data.result.verdict]}`}
          >
            {data.result.verdict}
          </p>
          <Section title="기법">{data.result.technique}</Section>
          <Section title="이유">
            <Lines items={data.result.reasons} />
          </Section>
          <Section title="걸린 금지 조건">
            <Lines items={data.result.violated} />
          </Section>
          <Section title="손절">{data.result.stop}</Section>
          <Section title="청산">
            <Lines items={data.result.targets} />
          </Section>
          <Section title="직접 확인">
            <Lines items={data.result.checkYourself} />
          </Section>
          <ResultFooter
            ruleIds={data.result.ruleIds}
            unknownRuleIds={data.unknownRuleIds}
            durationMs={data.durationMs}
          />
        </div>
      )}
    </div>
  );
}
