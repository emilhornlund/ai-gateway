import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import swagger from "@fastify/swagger";
import { z } from "zod";
import {
  GatewayError,
  errorBody,
  operation,
  requests,
  results,
  statusCodes,
  usage,
  type Operation,
} from "./contracts.js";
import { Registry } from "./registry.js";

export interface AppOptions {
  registry?: Registry;
  authorize?: (request: FastifyRequest) => readonly Operation[];
}
const json = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { target: "draft-7", cycles: "ref" });
/** Creates an independent HTTP application without opening a listening socket. */
export function createApp(options: AppOptions = {}): FastifyInstance {
  const app = Fastify({
    genReqId: () => randomUUID(),
    ajv: {
      customOptions: {
        removeAdditional: false,
        coerceTypes: false,
        useDefaults: false,
      },
    },
  });
  const registry = options.registry ?? new Registry();
  const allowed = (req: FastifyRequest) => {
    if (!options.authorize) throw new GatewayError("UNAUTHENTICATED");
    return options.authorize(req);
  };
  app.setErrorHandler((err, req, reply) => {
    const code =
      err instanceof GatewayError
        ? err.code
        : err instanceof Error && "statusCode" in err && err.statusCode === 413
          ? "PAYLOAD_TOO_LARGE"
          : err instanceof Error &&
              "statusCode" in err &&
              err.statusCode === 400
            ? "INVALID_REQUEST"
            : "INTERNAL_ERROR";
    reply.code(statusCodes[code]).send({
      error: {
        code,
        message: code.toLowerCase().replaceAll("_", " "),
        requestId: req.id,
      },
    });
  });
  app.register(swagger, {
    openapi: {
      openapi: "3.1.0",
      info: { title: "AI Gateway", version: "1.0.0" },
      components: {
        securitySchemes: { bearer: { type: "http", scheme: "bearer" } },
      },
    },
  });
  app.register(async (server) => {
    const health = {
      type: "object",
      properties: { status: { type: "string" } },
      required: ["status"],
    };
    server.get(
      "/api/v1/health",
      { schema: { response: { 200: health } } },
      async () => ({ status: "ok" }),
    );
    server.get(
      "/api/v1/ready",
      { schema: { response: { 200: health, 503: health } } },
      async (_, reply) => {
        const ready = await registry.ready();
        return reply
          .code(ready ? 200 : 503)
          .send({ status: ready ? "ready" : "unavailable" });
      },
    );
    const errors = Object.fromEntries(
      Object.values(statusCodes).map((code) => [code, json(errorBody)]),
    );
    const security = [{ bearer: [] }];
    server.get(
      "/api/v1/capabilities",
      {
        schema: {
          security,
          response: {
            ...errors,
            200: json(
              z.object({
                capabilities: z.array(
                  z.object({ operation, model: z.string() }),
                ),
              }),
            ),
          },
        },
      },
      async (req) => ({
        capabilities: allowed(req).flatMap((op) => {
          const route = registry.routes[op];
          return route ? [{ operation: op, model: route.model }] : [];
        }),
      }),
    );
    for (const op of operation.options) {
      const response = json(
        z.object({
          requestId: z.string(),
          provider: z.string(),
          model: z.string(),
          data: results[op],
          usage: usage.optional(),
        }),
      );
      server.post(
        "/api/v1/generate/" + op,
        {
          onRequest: async (req) => {
            if (!allowed(req).includes(op)) throw new GatewayError("FORBIDDEN");
          },
          schema: {
            security,
            body: json(requests[op]),
            response: { ...errors, 200: response },
          },
        },
        async () => {
          registry.resolve(op);
          throw new GatewayError("CAPABILITY_UNAVAILABLE");
        },
      );
    }
  });
  return app;
}
