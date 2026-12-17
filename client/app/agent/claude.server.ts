import { spawn } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { loadPrinciples, unknownRuleIds } from "./principles.server";

export type AgentKind = "briefing" | "recommend" | "advice";

export type AgentErrorCode =
  | "busy"
  | "claude_unavailable"
  | "timeout"
  | "invalid_output"
  | "principles_missing";

export class AgentError extends Error {
  code: AgentErrorCode;
  constructor(code: AgentErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export type ClaudeRequest = {
  kind: AgentKind;
  instruction: string;
  data: unknown;
  imagePaths: string[];
  schema: Record<string, unknown>;
  runDir: string;
};

export type ClaudeResult<T> = {
  output: T;
  unknownRuleIds: string[];
  durationMs: number;
};

const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");
export const RUNS_DIR = path.join(REPO_ROOT, "docs/agent/runs");
const DEFAULT_TIMEOUT_MS = 180_000;
const MODEL = "opus";

const pad = (n: number) => String(n).padStart(2, "0");

export async function createRunDir(kind: AgentKind): Promise<string> {
  const d = new Date();
  const stamp =
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}` +
    `-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  const dir = path.join(RUNS_DIR, `${stamp}-${kind}`);
  await fsp.mkdir(dir, { recursive: true });
  return dir;
}

// Windows의 claude는 .cmd 래퍼라 셸 없이 띄울 수 없다. 래퍼가 가리키는 exe를 직접 찾는다.
function claudeCommand(): string {
  if (process.platform !== "win32") return "claude";
  for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
    const exe = path.join(dir, "node_modules/@anthropic-ai/claude-code/bin/claude.exe");
    if (fs.existsSync(exe)) return exe;
  }
  return "claude";
}

// --safe-mode: CLAUDE.md·플러그인·훅·MCP를 끄고 구독 로그인은 그대로 쓴다
function claudeArgs(schema: Record<string, unknown>): string[] {
  return [
    "-p",
    "--safe-mode",
    "--model", MODEL,
    "--output-format", "json",
    "--json-schema", JSON.stringify(schema),
    "--allowedTools", "Read",
    "--permission-mode", "dontAsk",
  ];
}

function buildPrompt(req: ClaudeRequest, principles: string): string {
  const parts = [
    "아래 <원칙> 문서가 유일한 판단 기준이다. 문서에 없는 기준을 만들지 말고, 판단마다 근거가 된 규칙 ID를 ruleIds에 대괄호 없이 적어라.",
    `<원칙>\n${principles}\n</원칙>`,
    `<지시>\n${req.instruction}\n</지시>`,
    `<데이터>\n${JSON.stringify(req.data, null, 1)}\n</데이터>`,
  ];
  if (req.imagePaths.length > 0) {
    parts.push(
      `판단 전에 다음 차트 이미지를 Read 도구로 모두 읽어라:\n${req.imagePaths.join("\n")}`
    );
  }
  return parts.join("\n\n");
}

type ProcessResult = { code: number | null; stdout: string; stderr: string };

function runProcess(
  command: string,
  args: string[],
  input: string,
  cwd: string,
  timeoutMs: number,
  signal?: AbortSignal
): Promise<ProcessResult> {
  // API 키가 있으면 구독이 아니라 API 요금으로 과금된다
  const { ANTHROPIC_API_KEY: _removed, ...env } = process.env;

  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, windowsHide: true });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let aborted = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);
    // 요청한 쪽이 떠나면(창 닫음 등) 더 기다리지 않는다
    const onAbort = () => {
      aborted = true;
      child.kill();
    };
    signal?.addEventListener("abort", onAbort);
    if (signal?.aborted) onAbort();

    child.stdout.setEncoding("utf8").on("data", (c: string) => (stdout += c));
    child.stderr.setEncoding("utf8").on("data", (c: string) => (stderr += c));
    child.on("error", (e) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      reject(new AgentError("claude_unavailable", `claude를 실행할 수 없습니다: ${e.message}`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      if (aborted) {
        reject(new AgentError("timeout", "요청이 취소됐습니다"));
      } else if (timedOut) {
        reject(new AgentError("timeout", `${timeoutMs / 1000}초 안에 응답이 없습니다`));
      } else {
        resolve({ code, stdout, stderr });
      }
    });
    // 자식이 먼저 죽으면 쓰기 오류가 나지만 close에서 처리한다
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

function parseJson(text: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

let running = false;

// 판단은 한 번에 하나만. 데이터 수집부터 Claude 응답까지를 한 실행으로 묶는다.
export async function withAgentLock<T>(run: () => Promise<T>): Promise<T> {
  if (running) throw new AgentError("busy", "이미 실행 중입니다");
  running = true;
  try {
    return await run();
  } finally {
    running = false;
  }
}

export type RunOptions = {
  command?: string;
  args?: string[];
  timeoutMs?: number;
  signal?: AbortSignal;
};

export async function runClaude<T extends { ruleIds: string[] }>(
  req: ClaudeRequest,
  opts: RunOptions = {}
): Promise<ClaudeResult<T>> {
  const principles = await loadPrinciples().catch(() => {
    throw new AgentError("principles_missing", "원칙 문서(docs/agent/principles.md)가 없습니다");
  });

  await fsp.writeFile(
    path.join(req.runDir, "input.json"),
    JSON.stringify({ kind: req.kind, data: req.data, imagePaths: req.imagePaths }, null, 2)
  );

  const startedAt = Date.now();
  const { code, stdout, stderr } = await runProcess(
    opts.command ?? claudeCommand(),
    opts.args ?? claudeArgs(req.schema),
    buildPrompt(req, principles.text),
    req.runDir,
    opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    opts.signal
  );
  const durationMs = Date.now() - startedAt;

  const body = parseJson(stdout);
  if (code !== 0) {
    // 로그인 만료 같은 오류는 stderr가 아니라 stdout JSON의 result에 온다
    const reason = stderr.trim() || String(body?.result ?? stdout).trim();
    throw new AgentError("claude_unavailable", `claude 실행 실패: ${reason.slice(0, 300)}`);
  }

  const output = body?.structured_output as T | undefined;
  if (!output || !Array.isArray(output.ruleIds)) {
    throw new AgentError("invalid_output", "Claude가 형식에 맞는 결과를 내지 않았습니다");
  }

  await fsp.writeFile(path.join(req.runDir, "output.json"), JSON.stringify(output, null, 2));
  return {
    output,
    unknownRuleIds: unknownRuleIds(output.ruleIds, principles.ruleIds),
    durationMs,
  };
}
