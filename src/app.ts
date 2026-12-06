import { generate } from "./generation.js";
import { jobState, jobOperation, JobStore } from "./jobs.js";
import { JobScheduler } from "./job-scheduler.js";
import { Admission } from "./admission.js";
import { authenticator, readLimits, type Limits } from "./security.js";
import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import swagger from "@fastify/swagger";
import { z } from "zod";
import {
  GatewayError,
  errorBody,
  operation,
  reasoning,
  routeSelector,
  imageSizes,
  imageFormats,
  imageQualities,
  requests,
  results,
  statusCodes,
  usage,
  type Operation,
} from "./contracts.js";
import { Registry } from "./registry.js";

export interface AppOptions {
  jobStorage?: { directory: string; budget?: number };
  registry?: Registry;
  clients?: string;
  limits?: Limits;
  log?: boolean | { stream: NodeJS.WritableStream };
  authorize?: (request: FastifyRequest) => readonly Operation[];
}
const json = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { target: "draft-7", cycles: "ref" });
/** Creates an independent HTTP application without opening a listening socket. */
export function createApp(options: AppOptions = {}): FastifyInstance {
  const limits = options.limits ?? readLimits();
  const admission = new Admission(limits);
  const verify = authenticator(options.clients);
  const app = Fastify({
    logger: options.log ?? false,
    logController: new Fastify.LogController({ disableRequestLogging: true }),
    bodyLimit: limits.bodyBytes,
    requestTimeout: 30_000,
    forceCloseConnections: true,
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
  app.addHook("preSerialization", async (req, reply, payload) => {
    if (
      reply.statusCode === 200 &&
      req.routeOptions.url?.startsWith("/api/v1/generate/")
    ) {
      if (Buffer.byteLength(JSON.stringify(payload)) > limits.outputBytes)
        throw new GatewayError("INVALID_OUTPUT");
    }
    return payload;
  });
  const store = options.jobStorage
    ? new JobStore(options.jobStorage.directory, {
        ...options.jobStorage,
        report: (stats) =>
          app.log.info({ jobs: stats }, "job storage maintenance"),
      })
    : undefined;
  const jobs = store
    ? new JobScheduler(store, admission, registry, limits, verify.permits)
    : undefined;
  app.addHook("preClose", async () => {
    if (jobs) await jobs.shutdown();
    else await admission.shutdown();
  });
  app.addHook("onClose", async () => store?.close());
  const metadata = new WeakMap<
    FastifyRequest,
    {
      clientId?: string;
      capability?: Operation;
      errorCode?: string;
      provider?: string;
      model?: string;
      queueOutcome?: string;
      usage?: z.infer<typeof usage>;
    }
  >();
  app.addHook("onResponse", async (req, reply) => {
    req.log.info(
      {
        requestId: req.id,
        ...metadata.get(req),
        status: reply.statusCode,
        elapsedMs: reply.elapsedTime,
      },
      "request completed",
    );
  });
  const identity = (req: FastifyRequest) => {
    if (options.authorize)
      return { id: "fixture", operations: options.authorize(req) };
    const client = verify(req.headers.authorization);
    metadata.set(req, { clientId: client.id });
    return client;
  };
  app.setErrorHandler((err, req, reply) => {
    const code =
      err instanceof GatewayError
        ? err.code
        : err instanceof Error && "statusCode" in err && err.statusCode === 413
          ? "PAYLOAD_TOO_LARGE"
          : err instanceof Error &&
              "statusCode" in err &&
              (err.statusCode === 400 || err.statusCode === 415)
            ? "INVALID_REQUEST"
            : "INTERNAL_ERROR";
    metadata.set(req, { ...metadata.get(req), errorCode: code });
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
                  z.object({
                    operation,
                    model: z.string(),
                    provider: routeSelector.shape.provider,
                    reasoningEfforts: z.array(reasoning).optional(),
                    sizes: z.array(imageSizes).optional(),
                    formats: z.array(imageFormats).optional(),
                    qualities: z.array(imageQualities).optional(),
                  }),
                ),
              }),
            ),
          },
        },
      },
      async (req) => ({
        capabilities: identity(req).operations.flatMap((op) => {
          return (registry.routes[op] ?? []).map((route) => ({
            operation: op,
            model: route.model,
            provider: route.provider,
            ...(op === "image"
              ? {
                  sizes: imageSizes.options,
                  formats: imageFormats.options,
                  qualities: imageQualities.options,
                }
              : { reasoningEfforts: route.reasoningEfforts ?? [] }),
          }));
        }),
      }),
    );
    const ticket = z.object({ jobId: z.uuid(), status: jobState });
    server.get<{ Params: { id: string } }>(
      "/api/v1/jobs/:id",
      {
        schema: {
          security,
          params: json(z.object({ id: z.string() })),
          response: {
            ...errors,
            200: json(
              ticket.extend({
                operation: jobOperation,
                result: z
                  .object({
                    requestId: z.string(),
                    provider: z.string(),
                    model: z.string(),
                    usage: usage.optional(),
                    data: z.union([results.text, results.structured]),
                  })
                  .optional(),
                error: z
                  .object({ code: errorBody.shape.error.shape.code })
                  .optional(),
              }),
            ),
          },
        },
      },
      async (req, reply) => {
        reply.header("Cache-Control", "no-store");
        const client = identity(req);
        if (!store) throw new GatewayError("JOB_NOT_FOUND");
        const job = store.poll(client.id, req.params.id);
        if (!client.operations.includes(job.operation))
          throw new GatewayError("JOB_NOT_FOUND");
        if (job.status === "queued" || job.status === "running")
          reply.header("Retry-After", "2");
        return job;
      },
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
            if (!identity(req).operations.includes(op))
              throw new GatewayError("FORBIDDEN");
          },
          schema: {
            security,
            ...(op === "image"
              ? {}
              : {
                  headers: {
                    type: "object",
                    properties: {
                      prefer: {
                        type: "string",
                        description:
                          "Use respond-async for durable submission.",
                      },
                      "idempotency-key": {
                        type: "string",
                        description:
                          "Client-generated UUID required for respond-async.",
                      },
                    },
                  },
                }),
            body: {
              ...json(requests[op]),
              examples: [
                op === "structured"
                  ? {
                      prompt: "Return a greeting",
                      schema: {
                        type: "object",
                        properties: { greeting: { type: "string" } },
                        required: ["greeting"],
                        additionalProperties: false,
                      },
                    }
                  : op === "image"
                    ? { prompt: "A blue circle", format: "png" }
                    : { prompt: "Give a short greeting" },
              ],
            },
            response: {
              ...errors,
              200: response,
              ...(op === "image"
                ? {}
                : {
                    202: {
                      ...json(ticket.extend({ pollUrl: z.string() })),
                      examples: [
                        {
                          jobId: "fa1c001a-03be-4bfc-a0f6-8caeeccf0b52",
                          status: "queued",
                          pollUrl:
                            "/api/v1/jobs/fa1c001a-03be-4bfc-a0f6-8caeeccf0b52",
                        },
                      ],
                    },
                  }),
            },
          },
        },
        async (req, reply) => {
          metadata.set(req, {
            ...metadata.get(req),
            capability: op,
          });
          const preferences = String(req.headers.prefer ?? "")
            ?.split(",")
            .map((value) => value.trim().toLowerCase());
          if (preferences?.includes("respond-async")) {
            reply.header("Cache-Control", "no-store");
            const key = z.uuid().safeParse(req.headers["idempotency-key"]);
            if (op === "image" || !key.success)
              throw new GatewayError("INVALID_REQUEST");
            if (!jobs) throw new GatewayError("CAPABILITY_UNAVAILABLE");
            const job = jobs.submit(
              identity(req).id,
              key.data.toLowerCase(),
              op,
              req.body,
            );
            const pollUrl = "/api/v1/jobs/" + job.jobId;
            return reply
              .code(202)
              .header("Location", pollUrl)
              .header("Preference-Applied", "respond-async")
              .send({ ...job, pollUrl });
          }
          const connection = new AbortController();
          const abort = () =>
            connection.abort(new GatewayError("DEADLINE_EXCEEDED"));
          reply.raw.once("close", abort);
          if (reply.raw.destroyed) abort();
          try {
            const result = await generate(
              op,
              req.body,
              registry,
              limits,
              admission,
              req.id,
              connection.signal,
              (queued, route) =>
                metadata.set(req, {
                  ...metadata.get(req),
                  provider: route.provider,
                  model: route.model,
                  queueOutcome: queued ? "admitted_after_wait" : "admitted",
                }),
            );
            metadata.set(req, {
              ...metadata.get(req),
              provider: result.provider,
              model: result.model,
              ...(result.usage ? { usage: result.usage } : {}),
            });
            return result;
          } finally {
            reply.raw.off("close", abort);
          }
        },
      );
    }
  });
  return app;
}
