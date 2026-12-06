import { writeFile } from "node:fs/promises";
import { z } from "zod";
const op = z.enum(["text", "structured", "image"]).parse(process.argv[2]);
const url = process.env.GATEWAY_URL,
  token = process.env.GATEWAY_TOKEN;
if (!url || !token) throw new Error("Set GATEWAY_URL and GATEWAY_TOKEN");
const payload =
  op === "structured"
    ? {
        prompt: "Return a short greeting",
        schema: {
          type: "object",
          properties: { greeting: { type: "string" } },
          required: ["greeting"],
          additionalProperties: false,
        },
      }
    : op === "image"
      ? { prompt: "A blue circle", format: "png" }
      : { prompt: "Give a short greeting" };
const response = await fetch(new URL("/api/v1/generate/" + op, url), {
  method: "POST",
  headers: {
    authorization: "Bearer " + token,
    "Content-Type": "application/json",
  },
  body: JSON.stringify(payload),
});
if (!response.ok) throw new Error("Gateway returned HTTP " + response.status);
const body: unknown = await response.json();
if (op === "image") {
  const { data } = z
    .object({
      data: z.object({ mimeType: z.literal("image/png"), base64: z.string() }),
    })
    .parse(body);
  await writeFile("circle.png", Buffer.from(data.base64, "base64"), {
    flag: "wx",
    mode: 0o600,
  });
} else {
  const { requestId } = z
    .object({
      requestId: z.string(),
      data:
        op === "text"
          ? z.object({ text: z.string() })
          : z.object({ value: z.object({ greeting: z.string() }) }),
    })
    .parse(body);
  console.log("Generated", op, "for request", requestId);
}
