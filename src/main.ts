import { readRoutes, Registry } from "./registry.js";
import { createApp } from "./app.js";

const app = createApp({
  registry: new Registry(readRoutes(process.env.GATEWAY_ROUTES)),
});
await app.listen({ host: "127.0.0.1", port: 8080 });
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => void app.close());
}
