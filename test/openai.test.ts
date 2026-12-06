import { expect, it, vi } from "vitest";
import { apiProvider } from "../src/providers/openai.js";
import { readLimits } from "../src/security.js";
const limits = readLimits(),
  ctx = () => ({
    requestId: "id",
    signal: new AbortController().signal,
    deadline: Date.now() + 10000,
  });
const ok = (text: string) => ({
  status: "completed",
  model: "resolved-model",
  output: [
    {
      type: "message",
      status: "completed",
      content: [{ type: "output_text", text }],
    },
  ],
  usage: { input_tokens: 2, output_tokens: 1 },
});
it("requires explicit billing and credentials and maps Responses requests with no network", async () => {
  const fetcher = vi.fn<typeof fetch>(async () =>
    Response.json(ok('{"count":1}')),
  );
  expect(() => apiProvider(undefined, "fixture", limits, fetcher)).toThrow();
  expect(await apiProvider("enabled", undefined, limits, fetcher).ready()).toBe(
    false,
  );
  const p = apiProvider("enabled", "fixture", limits, fetcher);
  const result = await p.structured?.(
    { prompt: "fixture", schema: { type: "object" }, reasoningEffort: "low" },
    "m",
    ctx(),
  );
  expect(result).toEqual({
    data: { value: { count: 1 } },
    model: "resolved-model",
    usage: { inputTokens: 2, outputTokens: 1 },
  });
  const args = fetcher.mock.calls[0];
  expect(JSON.parse(String(args?.[1]?.body))).toMatchObject({
    model: "m",
    store: false,
    max_output_tokens: 4096,
    reasoning: { effort: "low" },
    text: { format: { strict: true, type: "json_schema" } },
  });
  expect(args?.[1]?.signal).toBeTruthy();
});
it("maps refusal, incomplete, upstream errors and cancellation without retries", async () => {
  for (const [status, body, code] of [
    [401, {}, "PROVIDER_NOT_READY"],
    [429, {}, "RATE_LIMITED"],
    [500, {}, "PROVIDER_ERROR"],
    [200, { ...ok("x"), status: "incomplete" }, "INVALID_OUTPUT"],
    [
      200,
      {
        ...ok("x"),
        output: [
          {
            type: "message",
            status: "completed",
            content: [{ type: "refusal", refusal: "no" }],
          },
        ],
      },
      "INVALID_OUTPUT",
    ],
  ] as const) {
    const fetcher = vi.fn(async () => Response.json(body, { status }));
    const p = apiProvider("enabled", "fixture", limits, fetcher);
    await expect(p.text?.({ prompt: "x" }, "m", ctx())).rejects.toMatchObject({
      code,
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  }
  const abort = new AbortController();
  abort.abort();
  const fetcher = vi.fn<typeof fetch>();
  await expect(
    apiProvider("enabled", "fixture", limits, fetcher).text?.(
      { prompt: "x" },
      "m",
      { ...ctx(), signal: abort.signal },
    ),
  ).rejects.toThrow();
  expect(fetcher).not.toHaveBeenCalled();
});
