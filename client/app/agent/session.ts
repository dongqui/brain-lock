export type SessionZone =
  | "장전"
  | "프리"
  | "1구간"
  | "2구간"
  | "3구간"
  | "애프터"
  | "마감";

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

// 통합(KRX+NXT) 거래 시간 기준. 경계는 분 단위(자정부터).
// 1·2구간 끝은 장 상황에 따라 30분씩 달라질 수 있으나 기본값을 쓴다.
const PRE_OPEN = 8 * 60;
const REGULAR_OPEN = 9 * 60;
const ZONE1_END = 10 * 60;
const ZONE2_END = 14 * 60;
const REGULAR_CLOSE = 15 * 60 + 30;
const AFTER_CLOSE = 20 * 60;

// 실행 PC의 시간대와 무관하게 KST로 판정한다. 공휴일은 판정하지 않는다.
export function getSessionZone(now: Date): SessionZone {
  const kst = new Date(now.getTime() + KST_OFFSET_MS);
  const day = kst.getUTCDay();
  if (day === 0 || day === 6) return "마감";

  const minutes = kst.getUTCHours() * 60 + kst.getUTCMinutes();
  if (minutes < PRE_OPEN) return "장전";
  if (minutes < REGULAR_OPEN) return "프리";
  if (minutes < ZONE1_END) return "1구간";
  if (minutes < ZONE2_END) return "2구간";
  if (minutes < REGULAR_CLOSE) return "3구간";
  if (minutes < AFTER_CLOSE) return "애프터";
  return "마감";
}
