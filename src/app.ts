import Fastify, { type FastifyInstance } from "fastify";

/** Creates an independent HTTP application without opening a listening socket. */
export function createApp(): FastifyInstance {
  const app = Fastify();
  app.get("/api/v1/health", async () => ({ status: "ok" }));
  return app;
}
