import { runTurn, jobSchema, codexError } from "./codex-turn.js";
process.once("message", async (message) => {
  try {
    const result = await runTurn(
      jobSchema.parse(message),
      process.cwd(),
      process.env.CODEX_HOME ?? "",
      new AbortController().signal,
    );
    process.send?.({ result }, () => process.disconnect());
  } catch (error) {
    process.send?.({ error: codexError(error).code }, () =>
      process.disconnect(),
    );
  }
});
