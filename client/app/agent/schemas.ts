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
  stocks: { code: string; name: string; rank: number }[];
  limitUpCount: number;
  reason: string;
  confidence: Confidence;
  userRegistered: boolean;
};

export type BriefingResult = {
  marketState: "강세" | "중립" | "약세";
  marketReason: string;
  leadingThemes: BriefingTheme[];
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

export const BRIEFING_SCHEMA = objectSchema({
  marketState: enumOf("강세", "중립", "약세"),
  marketReason: STRING,
  leadingThemes: {
    type: "array",
    items: objectSchema({
      name: STRING,
      strength: enumOf("강", "중", "약"),
      stocks: {
        type: "array",
        items: objectSchema({ code: STRING, name: STRING, rank: { type: "integer" } }),
      },
      limitUpCount: { type: "integer" },
      reason: STRING,
      confidence: enumOf("상", "중", "하"),
      userRegistered: { type: "boolean" },
    }),
  },
  timeZoneNote: STRING,
  cautions: STRINGS,
  checkYourself: STRINGS,
  ruleIds: STRINGS,
});
