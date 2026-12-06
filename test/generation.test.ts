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

it.each(["text", "structured"] as const)(
  "selects only the requested %s provider/model and validates its effort",
  async (op) => {
    const local = {
      provider: "codex",
      model: "model-a",
      reasoningEfforts: ["low"],
    };
    const second = { ...local, model: "model-b" };
    const paid = {
      provider: "openai",
      model: "model-a",
      reasoningEfforts: ["high"],
    };
    const routes = readRoutes(JSON.stringify({ [op]: [local, second, paid] }));
    const adapter = () => ({
      ready: vi.fn(async () => true),
      text: vi.fn(async () => ({ data: { text: "fixture" } })),
      structured: vi.fn(async () => ({ data: { value: { count: 1 } } })),
    });
    const codex = adapter(),
      openai = adapter();
    const app = createApp({
      registry: new Registry(routes, { codex, openai }),
      authorize: () => [op],
    });
    const payload =
      op === "text"
        ? { prompt: "fixture" }
        : { prompt: "fixture", schema: object("count", "integer") };
    const send = (extra: object) =>
      app.inject({
        method: "POST",
        url: "/api/v1/generate/" + op,
        payload: { ...payload, ...extra },
      });
    try {
      expect(
        (await app.inject("/api/v1/capabilities")).json().capabilities,
      ).toEqual([local, second, paid].map((r) => ({ operation: op, ...r })));
      for (const invalid of [
        {},
        { route: { model: "model-a" } },
        { route: { provider: "codex", model: "unknown" } },
        { route: { provider: "openai", model: "model-b" } },
        {
          route: { provider: "openai", model: "model-a" },
          reasoningEffort: "low",
        },
      ]) {
        expect((await send(invalid)).json().error.code).toBe("INVALID_REQUEST");
      }
      expect(codex.ready).not.toHaveBeenCalled();
      expect(openai.ready).not.toHaveBeenCalled();
      for (const choice of [second, paid]) {
        const route = { provider: choice.provider, model: choice.model };
        const response = await send({
          route,
          reasoningEffort: choice.reasoningEfforts[0],
        });
        expect(response.statusCode).toBe(200);
        expect(response.json()).toMatchObject(route);
        const selected = choice.provider === "codex" ? codex : openai;
        expect(selected[op]).toHaveBeenCalledWith(
          expect.objectContaining({
            reasoningEffort: choice.reasoningEfforts[0],
          }),
          choice.model,
          expect.anything(),
        );
      }
      openai.ready.mockResolvedValue(false);
      expect(
        (await send({ route: { provider: "openai", model: "model-a" } })).json()
          .error.code,
      ).toBe("PROVIDER_NOT_READY");
      expect(codex.ready).toHaveBeenCalledTimes(1);
    } finally {
      await app.close();
    }
  },
);
