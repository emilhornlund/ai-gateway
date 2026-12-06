import { imageModels } from "./providers/image.js";
import { apiProvider } from "./providers/openai.js";
import { codexProvider } from "./providers/codex.js";
import { readLimits } from "./security.js";
import { readRoutes, Registry } from "./registry.js";
import { JobStore } from "./jobs.js";
import { createApp } from "./app.js";

const routes = readRoutes(process.env.GATEWAY_ROUTES);
const limits = readLimits(process.env.GATEWAY_LIMITS);
const image = routes.image?.[0];
if (
  image &&
  (image.provider !== "openai" ||
    !imageModels.has(image.model) ||
    image.reasoningEfforts)
)
  throw new Error("Unsupported image route");
const configured = Object.values(routes).flatMap((options) => options ?? []);
const providers = configured.some((route) => route.provider === "codex")
  ? {
      codex: codexProvider(
        process.env.GATEWAY_CODEX_HOME ?? "/var/lib/ai-gateway/codex",
        limits.outputBytes,
        undefined,
        limits.outputTokens,
      ),
    }
  : {};
const api = configured.some((route) => route.provider === "openai")
  ? {
      openai: apiProvider(
        process.env.GATEWAY_API_BILLING,
        process.env.OPENAI_API_KEY,
        limits,
      ),
    }
  : {};
const app = createApp({
  clients: process.env.GATEWAY_CLIENTS ?? "[]",
  limits,
  log: true,
  registry: new Registry(routes, { ...providers, ...api }),
});
if (process.env.GATEWAY_JOBS_DIR !== undefined) {
  const store = new JobStore(process.env.GATEWAY_JOBS_DIR, {
    budget: Number(process.env.GATEWAY_JOB_STORAGE_BYTES ?? 268435456),
    report: (stats) => app.log.info({ jobs: stats }, "job storage maintenance"),
  });
  app.addHook("onClose", async () => store.close());
}
const bind = process.env.GATEWAY_BIND ?? "127.0.0.1";
if (bind !== "127.0.0.1" && bind !== "0.0.0.0")
  throw new Error("Invalid GATEWAY_BIND");
await app.listen({ host: bind, port: 8080 });
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => void app.close());
}
