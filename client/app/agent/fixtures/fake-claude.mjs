// 테스트용 가짜 claude 실행 파일. FAKE_MODE로 동작을 고른다.
const mode = process.env.FAKE_MODE ?? "ok";

// stdin을 끝까지 읽은 뒤 동작한다(실제 CLI처럼 프롬프트를 stdin으로 받는다)
let prompt = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => (prompt += chunk));
process.stdin.on("end", () => {
  if (mode === "ok") {
    process.stdout.write(
      JSON.stringify({
        structured_output: {
          ruleIds: ["눌림목-1", "없는규칙-9"],
          hasKey: "ANTHROPIC_API_KEY" in process.env,
          promptLength: prompt.length,
        },
      })
    );
  } else if (mode === "nostruct") {
    process.stdout.write(JSON.stringify({ result: "text" }));
  } else if (mode === "fail") {
    process.stderr.write("not logged in");
    process.exitCode = 1;
  } else if (mode === "slow") {
    setTimeout(() => {}, 5000);
  }
});
