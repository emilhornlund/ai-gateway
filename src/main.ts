import { createApp } from "./app.js";

const app = createApp();
await app.listen({ host: "127.0.0.1", port: 8080 });
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => void app.close());
}
