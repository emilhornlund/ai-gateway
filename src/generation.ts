import { z } from "zod";
import {
  GatewayError,
  modelId,
  requests,
  routeSelector,
  results,
  usage,
  type Operation,
} from "./contracts.js";
import { outputValidator } from "./schema.js";
import type { Registry, ExecutionContext } from "./registry.js";
import { checkBytes, type Limits } from "./security.js";
import { checkExecution, type Admission } from "./admission.js";

/** Validates the request and captures its approved execution route without invoking a provider. */
export function prepareGeneration(
  op: Operation,
  body: unknown,
  registry: Registry,
  limits: Limits,
) {
  const input = requests[op].parse(body);
  checkBytes(input.prompt, limits.promptBytes);
  const { route, provider } = registry.resolve(
    op,
    "route" in input ? input.route : undefined,
  );
  if (
    "reasoningEffort" in input &&
    input.reasoningEffort &&
    !route.reasoningEfforts?.includes(input.reasoningEffort)
  )
    throw new GatewayError("INVALID_REQUEST");
  let execute: (context: ExecutionContext) => Promise<unknown>;
  let validate: z.ZodType | undefined;
  if (op === "text" && provider.text) {
    const request = requests.text.parse(body),
      handler = provider.text;
    execute = (ctx) => handler(request, route.model, ctx);
  } else if (op === "structured" && provider.structured) {
    const request = requests.structured.parse(body),
      handler = provider.structured;
    let serialized: string;
    try {
      serialized = JSON.stringify(request.schema);
    } catch {
      throw new GatewayError("INVALID_REQUEST");
    }
    checkBytes(serialized, limits.schemaBytes);
    validate = outputValidator(request.schema);
    execute = (ctx) => handler(request, route.model, ctx);
  } else if (op === "image" && provider.image) {
    const request = requests.image.parse(body),
      handler = provider.image;
    execute = (ctx) => handler(request, route.model, ctx);
  } else throw new GatewayError("CAPABILITY_UNAVAILABLE");
  return {
    route,
    run: async (ctx: ExecutionContext) => {
      let raw: unknown;
      try {
        if (!(await provider.ready()))
          throw new GatewayError("PROVIDER_NOT_READY");
        checkExecution(ctx);
        raw = await execute(ctx);
      } catch (error) {
        if (error instanceof GatewayError) throw error;
        throw new GatewayError("PROVIDER_ERROR");
      }
      const parsed = z
        .strictObject({
          data: results[op],
          usage: usage.optional(),
          model: modelId.optional(),
        })
        .safeParse(raw);
      if (!parsed.success) throw new GatewayError("INVALID_OUTPUT");
      const { data } = parsed.data;
      if (
        Buffer.byteLength(JSON.stringify(data)) > limits.outputBytes ||
        ("text" in data && !data.text.trim())
      )
        throw new GatewayError("INVALID_OUTPUT");
      if (
        validate &&
        (!("value" in data) || !validate.safeParse(data.value).success)
      )
        throw new GatewayError("INVALID_OUTPUT");
      return {
        requestId: ctx.requestId,
        provider: route.provider,
        ...parsed.data,
        model: parsed.data.model ?? route.model,
      };
    },
  };
}

/** Executes a validated request once and returns only checked provider data. */
export async function generate(
  op: Operation,
  body: unknown,
  registry: Registry,
  limits: Limits,
  admission: Admission,
  id: string,
  signal: AbortSignal,
  onAdmit?: (queued: boolean, route: z.infer<typeof routeSelector>) => void,
) {
  const prepared = prepareGeneration(op, body, registry, limits);
  return admission.run(id, signal, prepared.run, (queued) =>
    onAdmit?.(queued, prepared.route),
  );
}
