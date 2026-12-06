import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { createApp } from "../dist/app.js";
import { Registry, readRoutes } from "../dist/registry.js";
import { apiProvider } from "../dist/providers/openai.js";
import { readLimits } from "../dist/security.js";

const token = randomBytes(32).toString("hex");
const png = await sharp({
  create: { width: 1024, height: 1024, channels: 3, background: "blue" },
})
  .png()
  .toBuffer();
const provider = apiProvider(
  "enabled",
  "fixture",
  readLimits(),
  async (url, init) => {
    if (String(url).endsWith("/images/generations"))
      return Response.json({ data: [{ b64_json: png.toString("base64") }] });
    const request = JSON.parse(init.body);
    return Response.json({
      status: "completed",
      output: [
        {
          type: "message",
          status: "completed",
          content: [
            {
              type: "output_text",
              text: request.text ? '{"ok":true}' : "fixture",
            },
          ],
        },
      ],
    });
  },
);
const registry = new Registry(
  readRoutes(
    JSON.stringify({
      text: { provider: "openai", model: "fixture" },
      structured: { provider: "openai", model: "fixture" },
      image: { provider: "openai", model: "gpt-image-1.5" },
    }),
  ),
  { openai: provider },
);
const app = createApp({
  registry,
  clients: JSON.stringify([
    { id: "smoke", token, operations: ["text", "structured", "image"] },
  ]),
});
try {
  for (const op of ["text", "structured", "image"]) {
    const payload =
      op === "structured"
        ? {
            prompt: "fixture",
            schema: {
              type: "object",
              properties: { ok: { type: "boolean" } },
              required: ["ok"],
              additionalProperties: false,
            },
          }
        : { prompt: "fixture" };
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/generate/" + op,
      headers: { authorization: "Bearer " + token },
      payload,
    });
    assert.equal(response.statusCode, 200);
    const data = response.json().data;
    if (op === "text") assert.equal(data.text, "fixture");
    if (op === "structured") assert.deepEqual(data.value, { ok: true });
    if (op === "image")
      assert.deepEqual(Buffer.from(data.base64, "base64"), png);
  }
} finally {
  await app.close();
}
console.log("Compiled text, structured and image contracts passed");
