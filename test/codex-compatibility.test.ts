import { Codex } from "@openai/codex-sdk";
import { expect, it } from "vitest";

it("constructs independent unused SDK threads without credentials", () => {
  const sdk = new Codex({ env: {} });
  const first = sdk.startThread({ sandboxMode: "read-only" });
  const second = sdk.startThread({ approvalPolicy: "never" });
  expect(first).not.toBe(second);
  expect(first.id).toBeNull();
  expect(typeof first.runStreamed).toBe("function");
});
