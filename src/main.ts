import { codexProvider } from "./providers/codex.js";
import { readLimits } from "./security.js";
import { readRoutes, Registry } from "./registry.js";
import { createApp } from "./app.js";

const routes = readRoutes(process.env.GATEWAY_ROUTES);
const limits = readLimits(process.env.GATEWAY_LIMITS);
const providers = Object.values(routes).some(
  (route) => route.provider === "codex",
)
  ? {
      codex: codexProvider(
        process.env.GATEWAY_CODEX_HOME ?? "/var/lib/ai-gateway/codex",
        limits.outputBytes,
        undefined,
        limits.outputTokens,
      ),
    }
  : {};
const app = createApp({
  clients: process.env.GATEWAY_CLIENTS ?? "[]",
  limits,
  log: true,
  registry: new Registry(routes, providers),
});
await app.listen({ host: "127.0.0.1", port: 8080 });
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => void app.close());
}
