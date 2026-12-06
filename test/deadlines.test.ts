import { expect, it, vi } from "vitest";
import { Admission } from "../src/admission.js";
import { generate } from "../src/generation.js";
import { Registry, readRoutes } from "../src/registry.js";
import { readLimits } from "../src/security.js";
it("skips an expired FIFO entry when its timer callback is delayed", async () => {
  const clock = vi.spyOn(Date, "now").mockReturnValue(0);
  try {
    const q = new Admission(
      readLimits('{"active":1,"queueMs":100,"executionMs":1000}'),
    );
    const signal = new AbortController().signal;
    const finish = Promise.withResolvers<void>();
    const first = q.run("active", signal, () => finish.promise);
    const staleWork = vi.fn();
    const stale = q.run("expired", signal, staleWork);
    clock.mockReturnValue(50);
    const live = q.run("live", signal, async () => "live");
    clock.mockReturnValue(100);
    finish.resolve();
    await first;
    await expect(stale).rejects.toMatchObject({ code: "DEADLINE_EXCEEDED" });
    expect(staleWork).not.toHaveBeenCalled();
    expect(await live).toBe("live");
  } finally {
    clock.mockRestore();
  }
});
it.each(["readiness", "completion"])(
  "enforces elapsed time at %s without timer delivery",
  async (boundary) => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(0);
    try {
      const limits = readLimits('{"executionMs":100}');
      const text = vi.fn(async () => {
        clock.mockReturnValue(101);
        return { data: { text: "fixture" } };
      });
      const provider = {
        text,
        ready: async () => {
          if (boundary === "readiness") clock.mockReturnValue(101);
          return true;
        },
      };
      const registry = new Registry(
        readRoutes('{"text":{"provider":"openai","model":"fixture"}}'),
        { openai: provider },
      );
      await expect(
        generate(
          "text",
          { prompt: "fixture" },
          registry,
          limits,
          new Admission(limits),
          "id",
          new AbortController().signal,
        ),
      ).rejects.toMatchObject({ code: "DEADLINE_EXCEEDED" });
      expect(text).toHaveBeenCalledTimes(boundary === "readiness" ? 0 : 1);
    } finally {
      clock.mockRestore();
    }
  },
);

it("never falls back from an unready or failing Codex route to a configured paid adapter", async () => {
  const limits = readLimits(),
    paid = vi.fn();
  const routes = readRoutes(
    '{"text":{"provider":"codex","model":"fixture"},"structured":{"provider":"openai","model":"fixture"}}',
  );
  for (const ready of [false, true]) {
    const registry = new Registry(routes, {
      codex: {
        ready: async () => ready,
        text: async () => {
          throw Error("fixture");
        },
      },
      openai: { ready: async () => true, text: paid, structured: paid },
    });
    await expect(
      generate(
        "text",
        { prompt: "fixture" },
        registry,
        limits,
        new Admission(limits),
        "id",
        new AbortController().signal,
      ),
    ).rejects.toMatchObject({
      code: ready ? "PROVIDER_ERROR" : "PROVIDER_NOT_READY",
    });
  }
  expect(paid).not.toHaveBeenCalled();
});
