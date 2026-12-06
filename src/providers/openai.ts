import { verifyImage, imageModels } from "./image.js";
import OpenAI from "openai";
import type { ResponseCreateParamsNonStreaming } from "openai/resources/responses/responses";
import { GatewayError } from "../contracts.js";
import type { ExecutionContext, Provider } from "../registry.js";
import type { Limits } from "../security.js";

/** Caps the decompressed HTTP body before the SDK materializes JSON, including upstream errors. */
function boundedFetch(fetcher: typeof fetch, max: number): typeof fetch {
  return async (input, init) => {
    const response = await fetcher(input, { ...init, redirect: "error" });
    const reader = response.body?.getReader();
    if (!reader) return response;
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let total = 0;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > max) {
          await reader.cancel();
          throw new GatewayError("INVALID_OUTPUT");
        }
        chunks.push(new Uint8Array(value));
      }
    } finally {
      reader.releaseLock();
    }
    return new Response(new Blob(chunks), {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  };
}
/** Maps SDK failures without retaining upstream bodies or messages. */
function apiError(error: unknown): GatewayError {
  if (error instanceof GatewayError) return error;
  if (error instanceof OpenAI.APIError) {
    if (error.cause instanceof GatewayError) return error.cause;
    if (error.status === 401 || error.status === 403)
      return new GatewayError("PROVIDER_NOT_READY");
    if (error.status === 429) return new GatewayError("RATE_LIMITED");
    if (error.status === 400) return new GatewayError("INVALID_REQUEST");
    if (error instanceof OpenAI.APIConnectionTimeoutError)
      return new GatewayError("DEADLINE_EXCEEDED");
  }
  return new GatewayError("PROVIDER_ERROR");
}
/** Creates an API-key provider with fixed origin, bounded responses and no retries. */
export function apiProvider(
  billing: string | undefined,
  key: string | undefined,
  limits: Limits,
  fetcher: typeof fetch = fetch,
): Provider {
  if (billing !== "enabled")
    throw new Error("OpenAI routing requires GATEWAY_API_BILLING=enabled");
  const client = key?.trim()
    ? new OpenAI({
        apiKey: key,
        baseURL: "https://api.openai.com/v1",
        maxRetries: 0,
        logLevel: "off",
        fetch: boundedFetch(fetcher, limits.outputBytes + 131072),
      })
    : undefined;
  async function call(
    params: ResponseCreateParamsNonStreaming,
    ctx: ExecutionContext,
  ) {
    if (!client) throw new GatewayError("PROVIDER_NOT_READY");
    try {
      const r = await client.responses.create(
        { ...params, store: false, max_output_tokens: limits.outputTokens },
        { signal: ctx.signal, timeout: Math.max(1, ctx.deadline - Date.now()) },
      );
      if (r.status !== "completed" || r.error || r.incomplete_details)
        throw new GatewayError("INVALID_OUTPUT");
      const parts: string[] = [];
      for (const item of r.output) {
        if (item.type === "reasoning") continue;
        if (item.type !== "message" || item.status !== "completed")
          throw new GatewayError("INVALID_OUTPUT");
        for (const part of item.content) {
          if (part.type !== "output_text")
            throw new GatewayError("INVALID_OUTPUT");
          parts.push(part.text);
        }
      }
      const text = parts.join("");
      if (!text.trim() || Buffer.byteLength(text) > limits.outputBytes)
        throw new GatewayError("INVALID_OUTPUT");
      return {
        text,
        ...(r.model ? { model: r.model } : {}),
        ...(r.usage
          ? {
              usage: {
                inputTokens: r.usage.input_tokens,
                outputTokens: r.usage.output_tokens,
              },
            }
          : {}),
      };
    } catch (error) {
      throw apiError(error);
    }
  }
  return {
    ready: async () => Boolean(client),
    image: async (input, model, ctx) => {
      if (!client) throw new GatewayError("PROVIDER_NOT_READY");
      if (!imageModels.has(model)) throw new GatewayError("INVALID_REQUEST");
      const size = input.size ?? "1024x1024",
        format = input.format ?? "png";
      try {
        const r = await client.images.generate(
          {
            model,
            prompt: input.prompt,
            n: 1,
            size,
            quality: input.quality ?? "medium",
            output_format: format,
          },
          {
            signal: ctx.signal,
            timeout: Math.max(1, ctx.deadline - Date.now()),
          },
        );
        if (r.data?.length !== 1) throw new GatewayError("INVALID_OUTPUT");
        const data = await verifyImage(
          r.data[0]?.b64_json,
          format,
          size,
          limits.outputBytes,
        );
        return {
          data,
          ...(r.usage
            ? {
                usage: {
                  inputTokens: r.usage.input_tokens,
                  outputTokens: r.usage.output_tokens,
                },
              }
            : {}),
        };
      } catch (error) {
        throw apiError(error);
      }
    },
    text: async (input, model, ctx) => {
      const { text, ...rest } = await call(
        {
          model,
          input: input.prompt,
          ...(input.reasoningEffort
            ? { reasoning: { effort: input.reasoningEffort } }
            : {}),
        },
        ctx,
      );
      return { data: { text }, ...rest };
    },
    structured: async (input, model, ctx) => {
      const { text, ...rest } = await call(
        {
          model,
          input: input.prompt,
          ...(input.reasoningEffort
            ? { reasoning: { effort: input.reasoningEffort } }
            : {}),
          text: {
            format: {
              type: "json_schema",
              name: "result",
              strict: true,
              schema: input.schema,
            },
          },
        },
        ctx,
      );
      try {
        return { data: { value: JSON.parse(text) }, ...rest };
      } catch {
        throw new GatewayError("INVALID_OUTPUT");
      }
    },
  };
}
