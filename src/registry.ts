import { z } from "zod";
import {
  GatewayError,
  operation,
  type Operation,
  reasoning,
  modelId,
  requests,
  results,
  usage,
} from "./contracts.js";

const route = z.strictObject({
  provider: z.enum(["codex", "openai"]),
  model: modelId,
  reasoningEfforts: z.array(reasoning).max(3).optional(),
  required: z.boolean().default(true),
});
const routesSchema = z.partialRecord(operation, route);
export type Routes = z.infer<typeof routesSchema>;

/** Reads the server-owned routing table. Invalid configuration fails startup without including values in errors. */
export function readRoutes(raw: string | undefined): Routes {
  try {
    return routesSchema.parse(JSON.parse(raw ?? "{}"));
  } catch {
    throw new Error("Invalid GATEWAY_ROUTES");
  }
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
      const r = routes[op];
      if (r && !providers[r.provider]?.[op])
        throw new Error("Configured capability has no adapter");
    }
  }
  resolve(op: Operation) {
    const route = this.routes[op];
    if (!route) throw new GatewayError("CAPABILITY_UNAVAILABLE");
    const provider = this.providers[route.provider];
    if (!provider) throw new GatewayError("PROVIDER_NOT_READY");
    return { route, provider };
  }
  async ready() {
    for (const route of Object.values(this.routes))
      if (route.required && !(await this.providers[route.provider]?.ready()))
        return false;
    return true;
  }
}
