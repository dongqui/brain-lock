import type { ReactNode } from "react";
import { agentErrorMessage } from "~/agent/agentFetch";
import { Lines, ResultFooter, Section } from "~/agent/AgentResultParts";
import type {
  AgentResponse,
  BriefingResult,
  CandidateNote,
  RecommendResult,
} from "~/agent/schemas";
import { useElapsedSeconds } from "~/agent/useElapsedSeconds";
import { useAgentRun } from "./agent/hooks/useAgentRun";

const STATE_COLOR: Record<BriefingResult["marketState"], string> = {
  강세: "text-red-400",
  중립: "text-gray-200",
  약세: "text-blue-400",
};

const URL_PATTERN = /(https?:\/\/\S+)/;

// 문장 안의 URL을 링크로 바꾼다
function Linked({ text }: { text: string }) {
  return (
    <>
      {text.split(URL_PATTERN).map((part, i) =>
        URL_PATTERN.test(part) ? (
          <a key={i} href={part} target="_blank" rel="noreferrer" className="text-blue-400 underline break-all">
            {part}
          </a>
        ) : (
          part
        )
      )}
    </>
  );
}

function LinkedLines({ items }: { items: string[] }) {
  if (items.length === 0) return <p className="text-gray-500">없음</p>;
  return (
    <ul className="list-disc pl-4 space-y-1">
      {items.map((item, i) => (
        <li key={i}>
          <Linked text={item} />
        </li>
      ))}
    </ul>
  );
}

function Card({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="bg-gray-900 border border-gray-700 rounded-xl p-4 space-y-3">
      <h2 className="text-sm font-semibold text-white">{title}</h2>
      {children}
    </div>
  );
}

const timeOf = (at: string) =>
  new Date(at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });

function BriefingView({ data }: { data: AgentResponse<BriefingResult> }) {
  const r = data.result;
  return (
    <Card title={`시황 브리핑 · ${timeOf(data.at)} 기준`}>
      <Section title="시장">
        <p>
          <span className={`font-bold ${STATE_COLOR[r.marketState]}`}>{r.marketState}</span>
          {" — "}
          {r.marketReason}
        </p>
      </Section>
      <Section title="주도 테마">
        {r.leadingThemes.length === 0 ? (
          <p className="text-gray-500">없음</p>
        ) : (
          <ul className="space-y-2">
            {r.leadingThemes.map((t) => (
              <li key={t.name} className="border border-gray-700 rounded-lg p-2">
                <p className="font-semibold text-white">
                  {t.name}
                  <span className="ml-2 text-xs font-normal text-gray-400">
                    강도 {t.strength} · 확신 {t.confidence}
                    {t.duration && ` · ${t.duration}`}
                    {t.limitUpCount > 0 && ` · 상한가 ${t.limitUpCount}`}
                    {t.userRegistered && " · 내 테마"}
                  </span>
                </p>
                <p className="text-xs text-gray-300 mt-1">
                  {[...t.stocks]
                    .sort((a, b) => a.rank - b.rank)
                    .map((s) => `${s.rank}등 ${s.name}`)
                    .join(" · ")}
                </p>
                <p className="text-xs text-gray-400 mt-1">{t.reason}</p>
              </li>
            ))}
          </ul>
        )}
      </Section>
      {r.recentThemes.length > 0 && (
        <Section title="최근 며칠 주도 테마 (오늘은 쉬는 중)">
          <ul className="space-y-2">
            {r.recentThemes.map((t) => (
              <li key={t.name} className="border border-gray-700 rounded-lg p-2">
                <p className="font-semibold text-white">
                  {t.name}
                  <span className="ml-2 text-xs font-normal text-gray-400">마지막 주도 {t.lastLedDate}</span>
                </p>
                <p className="text-xs text-gray-300 mt-1">
                  {[...t.stocks]
                    .sort((a, b) => a.rank - b.rank)
                    .map((s) => `${s.rank}등 ${s.name}`)
                    .join(" · ")}
                </p>
                <p className="text-xs text-gray-400 mt-1">{t.note}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title="지금 유효한 매매">{r.timeZoneNote}</Section>
      <Section title="주의">
        <Lines items={r.cautions} />
      </Section>
      <Section title="직접 확인">
        <LinkedLines items={r.checkYourself} />
      </Section>
      <ResultFooter ruleIds={r.ruleIds} unknownRuleIds={data.unknownRuleIds} durationMs={data.durationMs} />
    </Card>
  );
}

function Notes({ title, items }: { title: string; items: CandidateNote[] }) {
  if (items.length === 0) return null;
  return (
    <Section title={title}>
      <ul className="space-y-1">
        {items.map((c) => (
          <li key={c.code}>
            <span className="text-white">{c.name}</span>
            <span className="text-gray-400"> — {c.reason}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function RecommendView({ data }: { data: AgentResponse<RecommendResult> }) {
  const r = data.result;
  return (
    <Card title={`추천 종목 · ${timeOf(data.at)} 기준`}>
      {r.picks.length === 0 && (
        <p className="text-sm text-yellow-400">
          추천할 종목이 없습니다. {r.noPickReason}
        </p>
      )}
      {r.picks.map((p) => (
        <div key={p.code} className="border border-gray-700 rounded-lg p-3 space-y-2">
          <p className="font-semibold text-white">
            {p.name}
            <span className="ml-2 text-xs font-normal text-gray-400">
              {p.code} · {p.technique} · 확신 {p.confidence}
            </span>
          </p>
          <Section title="이유">
            <Lines items={p.reasons} />
          </Section>
          <Section title="진입">{p.entry}</Section>
          <Section title="손절">{p.stop}</Section>
          <Section title="청산">
            <Lines items={p.targets} />
          </Section>
          <Section title="위험">
            <Lines items={p.risks} />
          </Section>
          <p className="text-xs text-gray-500 break-words">근거 {p.ruleIds.join(", ")}</p>
        </div>
      ))}
      <Notes title="탈락" items={r.rejected} />
      <Notes title="판단하지 못한 후보" items={r.skipped} />
      <Section title="직접 확인">
        <LinkedLines items={r.checkYourself} />
      </Section>
      <ResultFooter ruleIds={r.ruleIds} unknownRuleIds={data.unknownRuleIds} durationMs={data.durationMs} />
    </Card>
  );
}

const BUTTON =
  "flex-1 py-2.5 rounded-lg border border-gray-600 text-sm text-gray-200 hover:bg-gray-800 disabled:text-gray-500 disabled:cursor-not-allowed transition-colors";

export default function Agent() {
  const briefing = useAgentRun<BriefingResult>("/api/agent/briefing");
  const recommend = useAgentRun<RecommendResult>("/api/agent/recommend");
  const running = briefing.isPending || recommend.isPending;
  const elapsed = useElapsedSeconds(running);

  return (
    <div className="min-h-screen bg-gray-950 text-gray-200 p-4">
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="flex justify-between items-center">
          <h1 className="text-base font-semibold text-white">에이전트</h1>
          <a href="/" className="text-xs text-gray-500 hover:text-white">← 주문</a>
        </div>

        <div className="flex gap-3">
          <button type="button" onClick={() => briefing.mutate()} disabled={running} className={BUTTON}>
            {briefing.isPending ? `브리핑 중... ${elapsed}초` : "시황 브리핑 받기"}
          </button>
          <button type="button" onClick={() => recommend.mutate()} disabled={running} className={BUTTON}>
            {recommend.isPending ? `추천 중... ${elapsed}초` : "추천 종목 받기"}
          </button>
        </div>
        <p className="text-xs text-gray-500">
          추천은 10분 이내 브리핑이 없으면 브리핑부터 실행합니다.
        </p>

        {briefing.isError && (
          <p className="text-sm text-red-400">
            {agentErrorMessage(briefing.error, "브리핑을 받지 못했습니다")}
          </p>
        )}
        {recommend.isError && (
          <p className="text-sm text-red-400">
            {agentErrorMessage(recommend.error, "추천을 받지 못했습니다")}
          </p>
        )}

        {briefing.data && <BriefingView data={briefing.data} />}
        {recommend.data && !briefing.data && (
          <p className="text-xs text-gray-500">
            추천에 쓰인 브리핑을 보려면 시황 브리핑을 받으세요.
          </p>
        )}
        {recommend.data && <RecommendView data={recommend.data} />}
      </div>
    </div>
  );
}
