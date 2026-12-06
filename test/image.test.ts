import { expect, it, vi } from "vitest";
import sharp from "sharp";
import { apiProvider } from "../src/providers/openai.js";
import { verifyImage } from "../src/providers/image.js";
import { readLimits } from "../src/security.js";
import { Registry, readRoutes } from "../src/registry.js";
import { createApp } from "../src/app.js";
it("authenticates, maps and verifies exactly one PNG and rejects unsupported options before dispatch", async () => {
  const png = await sharp({
    create: { width: 1024, height: 1024, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const fetcher = vi.fn<typeof fetch>(async () =>
    Response.json({ data: [{ b64_json: png.toString("base64") }] }),
  );
  const provider = apiProvider("enabled", "fixture", readLimits(), fetcher);
  const registry = new Registry(
    readRoutes('{"image":{"provider":"openai","model":"gpt-image-1.5"}}'),
    { openai: provider },
  );
  const app = createApp({ registry, authorize: () => ["image"] });
  try {
    const send = (payload: object) =>
      app.inject({ method: "POST", url: "/api/v1/generate/image", payload });
    const r = await send({
      prompt: "fixture",
      size: "1024x1024",
      format: "png",
    });
    expect(r.statusCode).toBe(200);
    expect(r.json().data.mimeType).toBe("image/png");
    expect(Buffer.from(r.json().data.base64, "base64").equals(png)).toBe(true);
    expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))).toMatchObject({
      n: 1,
      output_format: "png",
      size: "1024x1024",
    });
    expect(
      (await send({ prompt: "fixture", quality: "unsupported" })).statusCode,
    ).toBe(400);
    expect(fetcher).toHaveBeenCalledTimes(1);
    for (const [bytes, format, limit] of [
      [png.toString("base64"), "jpeg", 200000],
      [png.toString("base64"), "png", 32],
      ["a!?=", "png", 4096],
      [png.subarray(0, 40).toString("base64"), "png", 4096],
    ] as const)
      await expect(
        verifyImage(bytes, format, "1024x1024", limit),
      ).rejects.toMatchObject({ code: "INVALID_OUTPUT" });
  } finally {
    await app.close();
  }
});
