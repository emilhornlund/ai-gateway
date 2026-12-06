import { expect, it, vi } from "vitest";
import { z } from "zod";
import { readJsonSetting } from "../src/config.js";
import { Registry, readRoutes } from "../src/registry.js";
import { authenticator, readLimits } from "../src/security.js";
import { createApp } from "../src/app.js";
it("fails closed on duplicate settings, including escaped provider names", () => {
  for (const raw of [
    '{"text":{"provider":"codex","provider":"openai","model":"fixture"}}',
    String.raw`{"text":{"provider":"codex","pro\u0076ider":"openai","model":"fixture"}}`,
    '{"text":{},"text":{"provider":"openai","model":"fixture"}}',
  ])
    expect(() => readRoutes(raw)).toThrow(/^Invalid GATEWAY_ROUTES$/);
  expect(() => readLimits('{"active":1,"active":4}')).toThrow(
    /^Invalid GATEWAY_LIMITS$/,
  );
  expect(() =>
    authenticator(
      '[{"id":"a","id":"b","token":"private-sentinel","operations":[]}]',
    ),
  ).toThrow(/^Invalid GATEWAY_CLIENTS$/);
  const nested = [
    { label: 'quote " and } and { and ":"', child: { label: "other" } },
    { label: "next" },
  ];
  expect(
    readJsonSetting(z.unknown(), JSON.stringify(nested), "fixture"),
  ).toEqual(nested);
});
it("checks schema bytes before unsupported keywords and makes no provider call", async () => {
  const structured = vi.fn();
  const app = createApp({
    limits: readLimits('{"schemaBytes":32}'),
    authorize: () => ["structured"],
    registry: new Registry(
      readRoutes('{"structured":{"provider":"codex","model":"fixture"}}'),
      { codex: { ready: async () => true, structured } },
    ),
  });
  try {
    const r = await app.inject({
      method: "POST",
      url: "/api/v1/generate/structured",
      payload: {
        prompt: "fixture",
        schema: { type: "object", unsupported: "x".repeat(32) },
      },
    });
    expect(r.statusCode).toBe(413);
    expect(r.json().error.code).toBe("PAYLOAD_TOO_LARGE");
    expect(structured).not.toHaveBeenCalled();
  } finally {
    await app.close();
  }
});
