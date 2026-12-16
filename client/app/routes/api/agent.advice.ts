import type { ActionFunctionArgs } from "react-router";
import { runAdvice } from "~/agent/advice.server";
import { agentResponse, badRequest } from "~/agent/http.server";

export async function action({ request }: ActionFunctionArgs) {
  const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
  const code = body?.code;
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) {
    return badRequest("종목코드는 6자리 숫자여야 합니다");
  }
  return agentResponse(() => runAdvice(code, request.signal));
}
