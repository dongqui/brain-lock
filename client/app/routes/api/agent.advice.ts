import type { ActionFunctionArgs } from "react-router";
import { isStockCode, runAdvice } from "~/agent/advice.server";
import { agentResponse, badRequest } from "~/agent/http.server";

export async function action({ request }: ActionFunctionArgs) {
  const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
  const code = body?.code;
  if (!isStockCode(code)) {
    return badRequest("종목코드는 6자리여야 합니다");
  }
  return agentResponse(() => runAdvice(code, request.signal));
}
