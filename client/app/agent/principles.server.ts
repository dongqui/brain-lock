import fs from "node:fs/promises";
import path from "node:path";

// client/app/agent → 저장소 루트
const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");

export const PRINCIPLES_PATH = path.join(REPO_ROOT, "docs/agent/principles.md");

const RULE_ID = /\[([가-힣A-Za-z0-9]+-\d+)\]/g;

export function extractRuleIds(text: string): Set<string> {
  return new Set([...text.matchAll(RULE_ID)].map((m) => m[1]));
}

export async function loadPrinciples(): Promise<{
  text: string;
  ruleIds: Set<string>;
}> {
  // 테스트에서 임시 파일을 가리킬 수 있게 한다
  const file = process.env.AGENT_PRINCIPLES_PATH ?? PRINCIPLES_PATH;
  const text = await fs.readFile(file, "utf8");
  return { text, ruleIds: extractRuleIds(text) };
}

export function unknownRuleIds(used: string[], known: Set<string>): string[] {
  return used.filter((id) => !known.has(id));
}
