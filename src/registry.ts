import { readJsonSetting } from "./config.js";
import { z } from "zod";
import {
  GatewayError,
  operation,
  type Operation,
  reasoning,
  routeSelector,
  requests,
  results,
  usage,
} from "./contracts.js";

const route = routeSelector.extend({
  reasoningEfforts: z.array(reasoning).max(3).optional(),
  required: z.boolean().default(true),
});
const single = route.transform((value) => [value]);
const choices = z.union([
  single,
  z
    .array(route)
    .min(1)
    .refine(
      (items) =>
        new Set(items.map(({ provider, model }) => provider + "/" + model))
          .size === items.length,
    ),
]);
const routesSchema = z.strictObject({
  text: choices.optional(),
  structured: choices.optional(),
  image: single.optional(),
});
export type Routes = z.infer<typeof routesSchema>;

/** Reads the server-owned routing table. Invalid configuration fails startup without including values in errors. */
export function readRoutes(raw: string | undefined): Routes {
  return readJsonSetting(routesSchema, raw ?? "{}", "GATEWAY_ROUTES");
}

/** Context shared by all adapter calls. The deadline is Unix time in milliseconds. */
export interface ExecutionContext {
  signal: AbortSignal;
  deadline: number;
  requestId: string;
}
export type Handler<K extends Operation> = (
  input: z.infer<(typeof requests)[K]>,
  model: string,
  context: ExecutionContext,
) => Promise<{
  data: z.infer<(typeof results)[K]>;
  usage?: z.infer<typeof usage>;
  model?: string;
}>;
export type Provider = { ready: () => Promise<boolean> } & {
  [K in Operation]?: Handler<K>;
};

/** Resolves only explicitly configured operations and probes their local availability. */
export class Registry {
  constructor(
    readonly routes: Routes = {},
    readonly providers: Partial<Record<"codex" | "openai", Provider>> = {},
  ) {
    for (const op of operation.options) {
      for (const r of routes[op] ?? [])
        if (!providers[r.provider]?.[op])
          throw new Error("Configured capability has no adapter");
    }
  }
  resolve(op: Operation, selector?: z.infer<typeof routeSelector>) {
    const choices = this.routes[op];
    if (!choices?.length) throw new GatewayError("CAPABILITY_UNAVAILABLE");
    const route = selector
      ? choices.find(
          (r) => r.provider === selector.provider && r.model === selector.model,
        )
      : choices.length === 1
        ? choices[0]
        : undefined;
    if (!route) throw new GatewayError("INVALID_REQUEST");
    const provider = this.providers[route.provider];
    if (!provider) throw new GatewayError("PROVIDER_NOT_READY");
    return { route, provider };
  }
  async ready() {
    const required = new Set(
      operation.options
        .flatMap((op) => this.routes[op] ?? [])
        .filter((route) => route.required)
        .map((route) => route.provider),
    );
    for (const provider of required)
      if (!(await this.providers[provider]?.ready())) return false;
    return true;
  }
}
