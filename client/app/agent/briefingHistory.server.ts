import fs from "node:fs/promises";
import path from "node:path";
import type { BriefingResult, BriefingTheme } from "./schemas";

export type PreviousBriefing = {
  date: string; // YYYYMMDD
  marketState: BriefingResult["marketState"];
  leadingThemes: Pick<BriefingTheme, "name" | "strength" | "stocks">[];
};

const RUN_NAME = /^(\d{8})-\d{6}-briefing$/;

async function readBriefing(dir: string, date: string): Promise<PreviousBriefing | null> {
  try {
    const out = JSON.parse(await fs.readFile(path.join(dir, "output.json"), "utf8")) as BriefingResult;
    return {
      date,
      marketState: out.marketState,
      leadingThemes: out.leadingThemes.map((t) => ({ name: t.name, strength: t.strength, stocks: t.stocks })),
    };
  } catch {
    return null;
  }
}

// 실행 기록에서 today(YYYYMMDD) 이전 최근 maxDays일의 브리핑을 날짜마다 마지막 것으로, 오래된 날부터
export async function loadPreviousBriefings(
  runsDir: string,
  today: string,
  maxDays: number
): Promise<PreviousBriefing[]> {
  const names = await fs.readdir(runsDir).catch(() => [] as string[]);
  const runs = names
    .map((name) => ({ name, date: RUN_NAME.exec(name)?.[1] }))
    .filter((r): r is { name: string; date: string } => r.date !== undefined && r.date < today)
    .sort((a, b) => b.name.localeCompare(a.name));

  const byDate = new Map<string, PreviousBriefing>();
  for (const run of runs) {
    if (byDate.has(run.date)) continue;
    if (byDate.size === maxDays) break;
    const briefing = await readBriefing(path.join(runsDir, run.name), run.date);
    if (briefing) byDate.set(run.date, briefing);
  }
  return [...byDate.values()].reverse();
}
