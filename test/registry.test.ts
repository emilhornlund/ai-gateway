import { expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { readRoutes, Registry } from "../src/registry.js";
import { readFile } from "node:fs/promises";
it("rejects unknown providers, ambiguous inputs and unavailable adapters", () => {
  for (const raw of [
    '{"text":{"provider":"fake","model":"a"}}',
    '{"text":[]}',
    '{"structured":[{"provider":"codex","model":"a"},{"provider":"codex","model":"a"}]}',
    '{"image":[{"provider":"openai","model":"a"}]}',
    "[]",
    "{",
    '{"unknown":{}}',
  ])
    expect(() => readRoutes(raw)).toThrow("Invalid GATEWAY_ROUTES");
  expect(
    () => new Registry(readRoutes('{"text":{"provider":"codex","model":"a"}}')),
  ).toThrow();
});
it("routes only configured capabilities and probes required local readiness", async () => {
  const routes = readRoutes('{"text":{"provider":"codex","model":"a"}}');
  const registry = new Registry(routes, {
    codex: {
      ready: async () => false,
      text: async () => ({ data: { text: "fixture" } }),
    },
  });
  expect(registry.resolve("text").route).toEqual({
    provider: "codex",
    model: "a",
    required: true,
  });
  const app = createApp({ registry, authorize: () => ["text", "image"] });
  try {
    expect((await app.inject("/api/v1/ready")).statusCode).toBe(503);
    expect((await app.inject("/api/v1/health")).statusCode).toBe(200);
    expect(
      (await app.inject("/api/v1/capabilities")).json().capabilities,
    ).toEqual([
      {
        operation: "text",
        model: "a",
        provider: "codex",
        reasoningEfforts: [],
      },
    ]);
    for (const [op, payload, code] of [
      ["image", { prompt: "x" }, "CAPABILITY_UNAVAILABLE"],
      ["text", { prompt: "x", unknown: "private-sentinel" }, "INVALID_REQUEST"],
      ["structured", {}, "FORBIDDEN"],
    ] as const) {
      const res = await app.inject({
        method: "POST",
        url: "/api/v1/generate/" + op,
        payload,
      });
      expect(res.json().error.code).toBe(code);
      expect(res.json().error.requestId).toBeTruthy();
      expect(res.body).not.toContain("private-sentinel");
    }
  } finally {
    await app.close();
  }
});
it("documents the seven live routes and denies anonymous discovery", async () => {
  const app = createApp();
  try {
    expect((await app.inject("/api/v1/capabilities")).statusCode).toBe(401);
    const api = app.swagger();
    expect(Object.keys(api.paths ?? {})).toHaveLength(7);
    expect(api).toEqual(
      JSON.parse(await readFile("docs/api/openapi.json", "utf8")),
    );
  } finally {
    await app.close();
  }
});
