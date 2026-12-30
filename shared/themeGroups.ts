import { kiwoomClient } from "./client.js";
import type { ThemeGroupResponse } from "./types.js";

export type StockThemeIndex = Map<string, string[]>; // 종목코드(6자리) → 소속 테마 이름들

// 키움 조회 한도(초당 5회)를 넘지 않도록 두는 호출 간격
const CALL_GAP_MS = 250;

function todayKst(): string {
  return new Date(Date.now() + 9 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10)
    .replaceAll("-", "");
}

// ka90001을 종목검색(qry_tp 2)으로 불러 그 종목이 속한 테마 이름을 받는다
async function fetchStockThemes(code: string): Promise<string[]> {
  const { data } = await kiwoomClient.post<ThemeGroupResponse>(
    "/api/dostk/thme",
    {
      qry_tp: "2",
      stk_cd: code,
      date_tp: "1",
      thema_nm: "",
      flu_pl_amt_tp: "1",
      stex_tp: "3",
    },
    { headers: { "api-id": "ka90001" } }
  );
  return (data.thema_grp ?? []).map((g) => g.thema_nm);
}

// 같은 날짜 안에서는 종목별 결과를 메모리에 둔다. 실패한 종목은 결과에서 빠지고 다음에 다시 조회한다.
export function createThemeLookup(
  fetchThemes: (code: string) => Promise<string[]>,
  today: () => string,
  gapMs: number
): (codes: string[]) => Promise<StockThemeIndex> {
  let cacheDay = "";
  const cache: StockThemeIndex = new Map();

  return async (codes) => {
    if (today() !== cacheDay) {
      cache.clear();
      cacheDay = today();
    }
    const result: StockThemeIndex = new Map();
    for (const code of codes) {
      if (!cache.has(code)) {
        try {
          cache.set(code, await fetchThemes(code));
        } catch {
          continue;
        } finally {
          if (gapMs > 0) await new Promise((r) => setTimeout(r, gapMs));
        }
      }
      const themes = cache.get(code);
      if (themes) result.set(code, themes);
    }
    return result;
  };
}

export const getStockThemes = createThemeLookup(fetchStockThemes, todayKst, CALL_GAP_MS);
