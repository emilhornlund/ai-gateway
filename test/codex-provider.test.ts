import type { ThreadEvent, TurnOptions } from "@openai/codex-sdk";
import { expect, it, vi } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runTurn, codexError, jobSchema } from "../src/providers/codex-turn.js";
import { codexProvider } from "../src/providers/codex.js";
const message: ThreadEvent = {
  type: "item.completed",
  item: { type: "agent_message", id: "a", text: "fixture" },
};
const completion: ThreadEvent = {
  type: "turn.completed",
  usage: {
    input_tokens: 2,
    output_tokens: 1,
    cached_input_tokens: 0,
    cache_write_input_tokens: 0,
    reasoning_output_tokens: 0,
  },
};
async function* stream(events: ThreadEvent[]) {
  yield* events;
}

function fixture(
  events: (options: TurnOptions) => AsyncGenerator<ThreadEvent>,
) {
  return runTurn(
    { prompt: "fixture", model: "m", maxBytes: 100, maxTokens: 1 },
    "/scratch",
    "/credentials",
    new AbortController().signal,
    () => ({
      startThread: () => ({
        runStreamed: async (_prompt, options) => ({ events: events(options) }),
      }),
    }),
  );
}

it.each(["item.started", "item.updated", "item.completed"] as const)(
  "aborts immediately on unexpected %s",
  async (type) => {
    let aborted = false;
    const continued = vi.fn();
    await expect(
      fixture(async function* ({ signal }) {
        try {
          yield { type, item: { id: "x", type: "todo_list", items: [] } };
          continued();
          yield completion;
        } finally {
          aborted = signal?.aborted === true;
        }
      }),
    ).rejects.toMatchObject({ code: "INVALID_OUTPUT" });
    expect(aborted).toBe(true);
    expect(continued).not.toHaveBeenCalled();
  },
);

it("rejects incomplete or over-budget turns and sanitizes provider throttling", async () => {
  await expect(fixture(() => stream([message]))).rejects.toMatchObject({
    code: "INVALID_OUTPUT",
  });
  await expect(
    fixture(() =>
      stream([
        message,
        { ...completion, usage: { ...completion.usage, output_tokens: 2 } },
      ]),
    ),
  ).rejects.toMatchObject({ code: "INVALID_OUTPUT" });
  await expect(
    fixture(() =>
      stream([{ type: "turn.failed", error: { message: "429 private" } }]),
    ),
  ).rejects.toMatchObject({ code: "RATE_LIMITED", message: "RATE_LIMITED" });
});

it("maps one scoped SDK turn, usage, schema and reasoning without ambient keys", async () => {
  const signal = new AbortController().signal;
  const runStreamed = vi.fn(async () => ({
    events: stream([message, completion]),
  }));
  const startThread = vi.fn(() => ({ runStreamed })),
    start = vi.fn(() => ({ startThread }));
  const schema = { type: "object" };
  const result = await runTurn(
    {
      prompt: "fixture",
      model: "m",
      reasoningEffort: "low",
      maxBytes: 100,
      schema,
    },
    "/scratch",
    "/credentials",
    signal,
    start,
  );
  expect(result.usage).toEqual({ inputTokens: 2, outputTokens: 1 });
  expect(start).toHaveBeenCalledWith(
    expect.objectContaining({
      env: {
        PATH: process.env.PATH,
        HOME: "/scratch",
        TMPDIR: "/scratch",
        CODEX_HOME: "/credentials",
      },
    }),
  );
  expect(startThread).toHaveBeenCalledWith(
    expect.objectContaining({
      model: "m",
      modelReasoningEffort: "low",
      approvalPolicy: "never",
      sandboxMode: "read-only",
      webSearchMode: "disabled",
      networkAccessEnabled: false,
    }),
  );
  expect(runStreamed).toHaveBeenCalledWith("fixture", {
    signal: expect.any(AbortSignal),
    outputSchema: schema,
  });
});
it("maps local readiness, invalid structured output, auth and quota safely", async () => {
  const home = await mkdtemp(join(tmpdir(), "codex-test-"));
  try {
    const provider = codexProvider(home, 100, async () => ({
      text: "malformed",
    }));
    expect(await provider.ready()).toBe(false);
    await expect(
      provider.structured?.({ prompt: "fixture", schema: {} }, "m", {
        requestId: "id",
        signal: new AbortController().signal,
        deadline: Date.now() + 1000,
      }),
    ).rejects.toMatchObject({ code: "INVALID_OUTPUT" });
    for (const [msg, code] of [
      ["401 Unauthorized", "PROVIDER_NOT_READY"],
      ["rate limit", "RATE_LIMITED"],
      ["private", "PROVIDER_ERROR"],
    ])
      expect(codexError(Error(msg))).toMatchObject({ code, message: code });
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

it("terminates a live worker and its child and removes turn scratch before returning", async () => {
  const { isolatedTurn } = await import("../src/providers/codex.js");
  const { readFile, access } = await import("node:fs/promises");
  const dir = await mkdtemp(join(tmpdir(), "codex-cancel-")),
    marker = join(dir, "marker");
  const controller = new AbortController();
  try {
    const work = isolatedTurn(
      dir,
      { prompt: marker, model: "fixture", maxBytes: 100 },
      {
        requestId: "id",
        signal: controller.signal,
        deadline: Date.now() + 5000,
      },
      new URL("./fixtures/cancellable-worker.mjs", import.meta.url),
    );
    await vi.waitFor(async () =>
      expect(await readFile(marker, "utf8")).toContain("pid"),
    );
    const { pid, scratch } = JSON.parse(await readFile(marker, "utf8"));
    controller.abort();
    await expect(work).rejects.toThrow();
    await expect(access(scratch)).rejects.toThrow();
    await vi.waitFor(async () => {
      try {
        expect(
          (await readFile("/proc/" + pid + "/stat", "utf8")).split(" ")[2],
        ).toBe("Z");
      } catch (error) {
        if (!(
          error instanceof Error &&
          "code" in error &&
          error.code === "ENOENT"
        ))
          throw error;
      }
    });
  } finally {
    controller.abort();
    await rm(dir, { recursive: true, force: true });
  }
});

it("passes only execution fields to the strict Codex worker for selected routes", async () => {
  const provider = codexProvider("/unused", 100, async (_home, input) => {
    const job = jobSchema.parse(input);
    expect(job.model).toBe("fixture");
    expect(job.reasoningEffort).toBe("medium");
    return { text: job.schema ? "{}" : "fixture" };
  });
  const input = {
    prompt: "hello",
    route: { provider: "codex", model: "fixture" },
    reasoningEffort: "medium",
  } as const;
  const ctx = {
    requestId: "id",
    signal: new AbortController().signal,
    deadline: Date.now() + 1000,
  };
  await expect(provider.text?.(input, "fixture", ctx)).resolves.toMatchObject({
    data: { text: "fixture" },
  });
  await expect(
    provider.structured?.({ ...input, schema: {} }, "fixture", ctx),
  ).resolves.toMatchObject({ data: { value: {} } });
});
