import type { AgentErrorCode } from "./claude.server";

export type Confidence = "상" | "중" | "하";

export type AdviceResult = {
  verdict: "적합" | "보류" | "부적합";
  technique: string; // 없으면 "해당 기법 없음"
  reasons: string[];
  violated: string[];
  stop: string;
  targets: string[];
  checkYourself: string[];
  ruleIds: string[];
};

export type BriefingTheme = {
  name: string;
  strength: "강" | "중" | "약";
  duration: string; // 며칠째 강한지. 예: "3일째", "오늘 첫날"
  stocks: { code: string; name: string; rank: number }[];
  limitUpCount: number;
  reason: string;
  confidence: Confidence;
  userRegistered: boolean;
};

// 최근 며칠 주도였지만 오늘은 쉬는 테마
export type RecentTheme = {
  name: string;
  lastLedDate: string; // YYYYMMDD
  stocks: { code: string; name: string; rank: number }[];
  note: string;
};

export type BriefingResult = {
  marketState: "강세" | "중립" | "약세";
  marketReason: string;
  leadingThemes: BriefingTheme[];
  recentThemes: RecentTheme[];
  timeZoneNote: string;
  cautions: string[];
  checkYourself: string[];
  ruleIds: string[];
};

export type AgentResponse<T> = {
  result: T;
  unknownRuleIds: string[];
  durationMs: number;
  at: string;
};

export type AgentErrorResponse = {
  error: string;
  code: AgentErrorCode | "kiwoom" | "bad_request";
};

type Schema = Record<string, unknown>;

const STRING: Schema = { type: "string" };
const STRINGS: Schema = { type: "array", items: STRING };
const enumOf = (...values: string[]): Schema => ({ type: "string", enum: values });

// 모든 필드를 required로 두고 추가 필드를 막는다
export function objectSchema(properties: Record<string, Schema>): Schema {
  return {
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}

export const ADVICE_SCHEMA = objectSchema({
  verdict: enumOf("적합", "보류", "부적합"),
  technique: STRING,
  reasons: STRINGS,
  violated: STRINGS,
  stop: STRING,
  targets: STRINGS,
  checkYourself: STRINGS,
  ruleIds: STRINGS,
});

const THEME_STOCKS: Schema = {
  type: "array",
  items: objectSchema({ code: STRING, name: STRING, rank: { type: "integer" } }),
};

export const BRIEFING_SCHEMA = objectSchema({
  marketState: enumOf("강세", "중립", "약세"),
  marketReason: STRING,
  leadingThemes: {
    type: "array",
    items: objectSchema({
      name: STRING,
      strength: enumOf("강", "중", "약"),
      duration: STRING,
      stocks: THEME_STOCKS,
      limitUpCount: { type: "integer" },
      reason: STRING,
      confidence: enumOf("상", "중", "하"),
      userRegistered: { type: "boolean" },
    }),
  },
  recentThemes: {
    type: "array",
    items: objectSchema({ name: STRING, lastLedDate: STRING, stocks: THEME_STOCKS, note: STRING }),
  },
  timeZoneNote: STRING,
  cautions: STRINGS,
  checkYourself: STRINGS,
  ruleIds: STRINGS,
});

export type RecommendPick = {
  code: string;
  name: string;
  technique: string;
  reasons: string[];
  entry: string;
  stop: string;
  targets: string[];
  risks: string[];
  confidence: Confidence;
  ruleIds: string[];
};

export type CandidateNote = { code: string; name: string; reason: string };

export type RecommendResult = {
  picks: RecommendPick[];
  rejected: CandidateNote[];
  skipped: CandidateNote[]; // 차트 조회 실패로 판단하지 못한 후보. Claude가 아니라 코드가 채운다
  noPickReason: string; // picks가 비었을 때의 이유, 아니면 빈 문자열
  checkYourself: string[];
  ruleIds: string[];
};

export const RECOMMEND_SCHEMA = objectSchema({
  picks: {
    type: "array",
    items: objectSchema({
      code: STRING,
      name: STRING,
      technique: STRING,
      reasons: STRINGS,
      entry: STRING,
      stop: STRING,
      targets: STRINGS,
      risks: STRINGS,
      confidence: enumOf("상", "중", "하"),
      ruleIds: STRINGS,
    }),
  },
  rejected: {
    type: "array",
    items: objectSchema({ code: STRING, name: STRING, reason: STRING }),
  },
  noPickReason: STRING,
  checkYourself: STRINGS,
  ruleIds: STRINGS,
});
