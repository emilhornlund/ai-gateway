import { readLimits } from "./security.js";
import { readRoutes, Registry } from "./registry.js";
import { createApp } from "./app.js";

const app = createApp({
  clients: process.env.GATEWAY_CLIENTS ?? "[]",
  limits: readLimits(process.env.GATEWAY_LIMITS),
  log: true,
  registry: new Registry(readRoutes(process.env.GATEWAY_ROUTES)),
});
await app.listen({ host: "127.0.0.1", port: 8080 });
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => void app.close());
}
