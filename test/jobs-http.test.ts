import { randomUUID, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { request } from "node:http";
import { it, expect, vi } from "vitest";
import { createApp } from "../src/app.js";
import { Registry, readRoutes } from "../src/registry.js";
import { resultLifetime } from "../src/jobs.js";

it("recovers a lost acceptance, retains one execution, isolates owners and expires polling", async () => {
  const dir = mkdtempSync(join(tmpdir(), "job-http-"));
  const tokens = [
    randomBytes(32).toString("hex"),
    randomBytes(32).toString("hex"),
  ];
  let now = Date.now();
  const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
  const started = Promise.withResolvers<void>(),
    finish = Promise.withResolvers<void>();
  const structured = vi.fn(async () => {
    started.resolve();
    await finish.promise;
    return { data: { value: { ok: true } } };
  });
  const app = createApp({
    clients: JSON.stringify(
      tokens.map((token, i) => ({
        id: String(i),
        token,
        operations: ["structured", "image"],
      })),
    ),
    jobStorage: { directory: dir },
    registry: new Registry(
      readRoutes(
        '{"structured":{"provider":"codex","model":"test","reasoningEfforts":["low"]}}',
      ),
      { codex: { ready: async () => true, structured } },
    ),
  });
  const headers = {
    authorization: "Bearer " + tokens[0],
    prefer: "respond-async",
    "idempotency-key": randomUUID(),
    "content-type": "application/json",
  };
  const payload = {
    prompt: "fixture",
    schema: {
      type: "object",
      properties: { ok: { type: "boolean" } },
      required: ["ok"],
      additionalProperties: false,
    },
    route: { provider: "codex", model: "test" },
    reasoningEffort: "low",
  };
  const path = "/api/v1/generate/structured";
  try {
    const url = await app.listen({ host: "127.0.0.1", port: 0 });
    const req = request(url + path, { method: "POST", headers });
    req.on("error", () => {});
    req.end(JSON.stringify(payload));
    await started.promise;
    req.destroy();
    const [a, b] = await Promise.all(
      [1, 2].map(() =>
        app.inject({ method: "POST", url: path, headers, payload }),
      ),
    );
    if (!a || !b) throw new Error("Missing duplicate submission response");
    expect(a.statusCode).toBe(202);
    expect(a.json().jobId).toBe(b.json().jobId);
    expect(a.headers["preference-applied"]).toBe("respond-async");
    const location = a.json().pollUrl;
    expect(a.headers.location).toBe(location);
    const get = (token: string) =>
      app.inject({
        url: location,
        headers: { authorization: "Bearer " + token },
      });
    expect((await get(tokens[1]!)).statusCode).toBe(404);
    expect((await get(tokens[0]!)).headers["retry-after"]).toBe("2");
    expect(
      (
        await app.inject({
          method: "POST",
          url: path,
          headers,
          payload: { ...payload, prompt: "different" },
        })
      ).statusCode,
    ).toBe(409);
    for (const [url, key] of [
      [path, "bad"],
      ["/api/v1/generate/image", randomUUID()],
    ] as const)
      expect(
        (
          await app.inject({
            method: "POST",
            url,
            headers: { ...headers, "idempotency-key": key },
            payload: url === path ? payload : { prompt: "fixture" },
          })
        ).statusCode,
      ).toBe(400);
    finish.resolve();
    await vi.waitFor(async () =>
      expect((await get(tokens[0]!)).json()).toMatchObject({
        status: "succeeded",
        result: {
          provider: "codex",
          model: "test",
          data: { value: { ok: true } },
        },
      }),
    );
    expect(structured).toHaveBeenCalledOnce();
    now += resultLifetime;
    expect((await get(tokens[0]!)).statusCode).toBe(404);
  } finally {
    finish.resolve();
    await app.close();
    clock.mockRestore();
    rmSync(dir, { recursive: true, force: true });
  }
});

it("denies explicit async requests when storage is disabled", async () => {
  const app = createApp({ authorize: () => ["text"] });
  try {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/generate/text",
      headers: { prefer: "respond-async", "idempotency-key": randomUUID() },
      payload: { prompt: "fixture" },
    });
    expect(response.statusCode).toBe(422);
  } finally {
    await app.close();
  }
});
