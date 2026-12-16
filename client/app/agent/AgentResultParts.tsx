import type { ReactNode } from "react";

export const DISCLAIMER =
  "본인 매매 원칙 문서를 기준으로 한 점검 결과이며 투자 권유가 아닙니다";

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold text-gray-400">{title}</p>
      <div className="mt-1 text-sm text-gray-200">{children}</div>
    </div>
  );
}

export function Lines({ items }: { items: string[] }) {
  if (items.length === 0) return <p className="text-gray-500">없음</p>;
  return (
    <ul className="list-disc pl-4 space-y-1">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

// 근거 규칙 ID, 문서에 없는 ID 경고, 고지 문구
export function ResultFooter({
  ruleIds,
  unknownRuleIds,
  durationMs,
}: {
  ruleIds: string[];
  unknownRuleIds: string[];
  durationMs: number;
}) {
  return (
    <>
      <Section title="근거 규칙">
        <p className="text-xs text-gray-400 break-words">{ruleIds.join(", ") || "없음"}</p>
      </Section>
      {unknownRuleIds.length > 0 && (
        <p className="text-xs text-yellow-400">
          원칙 문서에 없는 근거가 포함됐습니다: {unknownRuleIds.join(", ")}
        </p>
      )}
      <p className="text-xs text-gray-500">
        {DISCLAIMER} · {Math.round(durationMs / 1000)}초
      </p>
    </>
  );
}
