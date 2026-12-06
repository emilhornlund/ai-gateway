import { z } from "zod";

export const operation = z.enum(["text", "structured", "image"]);
export type Operation = z.infer<typeof operation>;
export const modelId = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/);
export const routeSelector = z.strictObject({
  provider: z.enum(["codex", "openai"]),
  model: modelId,
});
export const reasoning = z.enum(["low", "medium", "high"]);
export const imageSizes = z.enum(["1024x1024", "1536x1024", "1024x1536"]);
export const imageFormats = z.enum(["png", "jpeg", "webp"]);
export const imageQualities = z.enum(["low", "medium", "high"]);
const prompt = z.string().min(1);
export const requests = {
  text: z.strictObject({
    prompt,
    route: routeSelector.optional(),
    reasoningEffort: reasoning.optional(),
  }),
  structured: z.strictObject({
    prompt,
    route: routeSelector.optional(),
    reasoningEffort: reasoning.optional(),
    schema: z.record(z.string(), z.unknown()),
  }),
  image: z.strictObject({
    prompt,
    size: imageSizes.optional(),
    quality: imageQualities.optional(),
    format: imageFormats.optional(),
  }),
};
export const results = {
  text: z.strictObject({ text: z.string() }),
  structured: z.strictObject({ value: z.unknown() }),
  image: z.strictObject({
    mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
    base64: z.string(),
  }),
};
export const usage = z.strictObject({
  inputTokens: z.number().int().nonnegative().optional(),
  outputTokens: z.number().int().nonnegative().optional(),
});
export const statusCodes = {
  INVALID_REQUEST: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  PAYLOAD_TOO_LARGE: 413,
  CAPABILITY_UNAVAILABLE: 422,
  RATE_LIMITED: 429,
  QUEUE_FULL: 429,
  IDEMPOTENCY_CONFLICT: 409,
  JOB_STORAGE_FULL: 503,
  JOB_NOT_FOUND: 404,
  QUEUE_EXPIRED: 504,
  PROVIDER_ERROR: 502,
  INVALID_OUTPUT: 502,
  PROVIDER_NOT_READY: 503,
  DEADLINE_EXCEEDED: 504,
  INTERNAL_ERROR: 500,
} as const;
export type ErrorCode = keyof typeof statusCodes;
/** Carries a public error code across the service boundary without upstream details. */
export class GatewayError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
  }
}
export const errorBody = z.strictObject({
  error: z.strictObject({
    code: z.enum(Object.keys(statusCodes) as [ErrorCode, ...ErrorCode[]]),
    message: z.string(),
    requestId: z.string(),
  }),
});
