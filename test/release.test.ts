import { it, expect, vi } from "vitest";
import { randomBytes } from "node:crypto";
import { request } from "node:http";
import { Writable } from "node:stream";
import { createApp } from "../src/app.js";
import { readRoutes, Registry } from "../src/registry.js";
const token = randomBytes(32).toString("hex");
const clients = JSON.stringify([{ id: "test", token, operations: ["text"] }]);
const routes = readRoutes(
  '{"text":{"provider":"codex","model":"fixture","reasoningEfforts":["low"]}}',
);
it("advertises only allowed reasoning and logs safe execution metadata", async () => {
  const writes: string[] = [];
  const text = vi.fn(async () => ({
    data: { text: "output-sentinel" },
    usage: { outputTokens: 1 },
  }));
  const app = createApp({
    clients,
    registry: new Registry(routes, {
      codex: { ready: async () => true, text },
    }),
    log: {
      stream: new Writable({
        write(chunk, _encoding, done) {
          writes.push(String(chunk));
          done();
        },
      }),
    },
  });
  const headers = { authorization: "Bearer " + token };
  try {
    expect(
      (await app.inject({ url: "/api/v1/capabilities", headers })).json()
        .capabilities[0].reasoningEfforts,
    ).toEqual(["low"]);
    const post = (reasoningEffort: string) =>
      app.inject({
        method: "POST",
        url: "/api/v1/generate/text",
        headers,
        payload: { prompt: "input-sentinel", reasoningEffort },
      });
    expect((await post("high")).statusCode).toBe(400);
    expect(text).not.toHaveBeenCalled();
    expect((await post("low")).statusCode).toBe(200);
    const logs = writes.join("");
    expect(logs).not.toMatch(/input-sentinel|output-sentinel/);
    expect(logs).not.toContain(token);
    expect(writes.map((x) => JSON.parse(x))).toContainEqual(
      expect.objectContaining({
        queueOutcome: "admitted",
        model: "fixture",
        provider: "codex",
        usage: { outputTokens: 1 },
      }),
    );
  } finally {
    await app.close();
  }
});
it("propagates a real socket disconnect to active provider work", async () => {
  const started = Promise.withResolvers<void>(),
    terminated = Promise.withResolvers<void>();
  const app = createApp({
    clients,
    registry: new Registry(routes, {
      codex: {
        ready: async () => true,
        text: async (_input, _model, ctx) => {
          started.resolve();
          await new Promise<void>((resolve) =>
            ctx.signal.addEventListener("abort", () => resolve(), {
              once: true,
            }),
          );
          terminated.resolve();
          return { data: { text: "discarded" } };
        },
      },
    }),
  });
  try {
    const url = await app.listen({ host: "127.0.0.1", port: 0 });
    const req = request(url + "/api/v1/generate/text", {
      method: "POST",
      headers: {
        authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
    });
    req.on("error", () => {});
    req.end(JSON.stringify({ prompt: "fixture" }));
    await started.promise;
    req.destroy();
    await terminated.promise;
  } finally {
    await app.close();
  }
});
