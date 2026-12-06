import { createApp } from "../dist/app.js";
import { writeFile } from "node:fs/promises";
const app = createApp();
try {
  await app.ready();
  await writeFile(
    new URL("../docs/api/openapi.json", import.meta.url),
    JSON.stringify(app.swagger(), null, 2) + "\n",
  );
} finally {
  await app.close();
}
