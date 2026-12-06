// Runs only in the credential-free container smoke, against the compiled production modules.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { mock } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { createApp } from "/app/dist/app.js";
import { readLimits } from "/app/dist/security.js";
import { readRoutes, Registry } from "/app/dist/registry.js";

const dir = "/var/lib/ai-gateway/jobs";
const evidence = dir + "/accepted.json",
  ledger = dir + "/invocations";
const restart = existsSync(evidence);
mock.timers.enable({ apis: ["Date", "setInterval"], now: Date.now() });
const token = randomBytes(32).toString("hex");
const headers = { authorization: "Bearer " + token };
const app = createApp({
  clients: JSON.stringify([{ id: "smoke", token, operations: ["text"] }]),
  limits: readLimits('{"active":1}'),
  jobStorage: { directory: dir },
  registry: new Registry(
    readRoutes('{"text":{"provider":"codex","model":"offline"}}'),
    {
      codex: {
        ready: async () => true,
        text: async ({ prompt }) => {
          appendFileSync(ledger, prompt + "\n");
          if (prompt === "interrupted") await new Promise(() => {});
          return { data: { text: "fixture" } };
        },
      },
    },
  ),
});
await app.listen({ host: "127.0.0.1", port: 8080 });
async function submit(prompt, key = randomUUID()) {
  const response = await app.inject({
    method: "POST",
    url: "/api/v1/generate/text",
    headers: { ...headers, prefer: "respond-async", "idempotency-key": key },
    payload: { prompt },
  });
  assert.equal(response.statusCode, 202);
  return response.json().pollUrl;
}
async function status(url, expected) {
  for (let i = 0; i < 100; i++) {
    const response = await app.inject({ url, headers });
    assert.equal(response.statusCode, 200);
    if (response.json().status === expected) return response.json();
    await delay(50);
  }
  throw Error("Unexpected job state");
}
if (!restart) {
  const done = await submit("completed");
  await status(done, "succeeded");
  const interrupted = await submit("interrupted");
  await status(interrupted, "running");
  const key = randomUUID();
  const [a, b] = await Promise.all([
    submit("queued", key),
    submit("queued", key),
  ]);
  assert.equal(a, b);
  await status(a, "queued");
  assert.equal(readFileSync(ledger, "utf8"), "completed\ninterrupted\n");
  writeFileSync(
    evidence,
    JSON.stringify({ done, interrupted, queued: a, key }),
  );
} else {
  const { done, interrupted, queued, key } = JSON.parse(
    readFileSync(evidence, "utf8"),
  );
  assert.equal((await status(done, "succeeded")).result.data.text, "fixture");
  await status(interrupted, "outcome_unknown");
  await status(queued, "succeeded");
  assert.equal(await submit("queued", key), queued);
  assert.equal(
    readFileSync(ledger, "utf8"),
    "completed\ninterrupted\nqueued\n",
  );
  // Exercise periodic maintenance while idle without a real hour of waiting.
  mock.timers.tick(61 * 60_000);
  await app.close();
  const db = new DatabaseSync(dir + "/jobs.sqlite", { readOnly: true });
  assert.equal(db.prepare("SELECT count(*) AS n FROM jobs").get().n, 0);
  db.close();
  console.log(
    "Crash recovery, owner retry, single invocation and idle job cleanup passed",
  );
}
