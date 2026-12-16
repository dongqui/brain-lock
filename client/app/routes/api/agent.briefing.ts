import { runBriefing } from "~/agent/briefing.server";
import { agentResponse } from "~/agent/http.server";

export function action() {
  return agentResponse(runBriefing);
}
