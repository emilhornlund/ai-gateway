import { expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { readRoutes, Registry } from "../src/registry.js";
import { GatewayError } from "../src/contracts.js";
import { readLimits } from "../src/security.js";
const object = (key: string, type: string) => ({
  type: "object",
  properties: { [key]: { type } },
  required: [key],
  additionalProperties: false,
});
it("generates text and independently checks recipe and quiz values", async () => {
  const structured = vi.fn(async (req: { prompt: string }) => ({
    data: {
      value:
        req.prompt === "recipe" ? { servings: 4 } : { question: "fixture" },
    },
  }));
  const registry = new Registry(
    readRoutes(
      JSON.stringify({
        text: { provider: "codex", model: "m", reasoningEfforts: ["low"] },
        structured: { provider: "codex", model: "m" },
      }),
    ),
    {
      codex: {
        ready: async () => true,
        structured,
        text: async (req) => ({
          data: { text: req.reasoningEffort ?? "none" },
          usage: { outputTokens: 1 },
        }),
      },
    },
  );
  const app = createApp({ registry, authorize: () => ["structured", "text"] });
  const send = (op: string, payload: object) =>
    app.inject({ method: "POST", url: "/api/v1/generate/" + op, payload });
  try {
    const text = await send("text", { prompt: "x", reasoningEffort: "low" });
    expect(text.statusCode).toBe(200);
    expect(text.json()).toMatchObject({
      provider: "codex",
      model: "m",
      data: { text: "low" },
      usage: { outputTokens: 1 },
    });
    for (const [prompt, schema, value] of [
      ["recipe", object("servings", "integer"), { servings: 4 }],
      ["quiz", object("question", "string"), { question: "fixture" }],
    ] as const) {
      const r = await send("structured", { prompt, schema });
      expect(r.json().data.value).toEqual(value);
    }
    expect(
      (
        await send("structured", {
          prompt: "quiz",
          schema: object("count", "integer"),
        })
      ).json().error.code,
    ).toBe("INVALID_OUTPUT");
    const calls = structured.mock.calls.length;
    for (const schema of [
      { $ref: "https://invalid.example" },
      { ...object("x", "string"), pattern: ".*" },
      object("constructor", "string"),
    ]) {
      expect(
        (await send("structured", { prompt: "x", schema })).json().error.code,
      ).toBe("INVALID_REQUEST");
    }
    expect(structured).toHaveBeenCalledTimes(calls);
  } finally {
    await app.close();
  }
});
it("sanitizes failed calls and rejects oversized and incomplete outputs", async () => {
  const registry = new Registry(
    readRoutes('{"text":{"provider":"codex","model":"m"}}'),
    {
      codex: {
        ready: async () => true,
        text: async ({ prompt }) => {
          if (prompt === "fail") throw Error("private-upstream-body");
          if (prompt === "refuse") throw new GatewayError("INVALID_OUTPUT");
          return { data: { text: "x".repeat(200) } };
        },
      },
    },
  );
  const app = createApp({
    registry,
    authorize: () => ["text"],
    limits: readLimits('{"outputBytes":128}'),
  });
  try {
    for (const [prompt, code] of [
      ["fail", "PROVIDER_ERROR"],
      ["refuse", "INVALID_OUTPUT"],
      ["big", "INVALID_OUTPUT"],
    ]) {
      const r = await app.inject({
        method: "POST",
        url: "/api/v1/generate/text",
        payload: { prompt },
      });
      expect(r.json().error.code).toBe(code);
      expect(r.body).not.toContain("private-upstream-body");
    }
  } finally {
    await app.close();
  }
});
