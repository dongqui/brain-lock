import { agentResponse } from "~/agent/http.server";
import { runRecommend } from "~/agent/recommend.server";

export function action() {
  return agentResponse(runRecommend);
}
