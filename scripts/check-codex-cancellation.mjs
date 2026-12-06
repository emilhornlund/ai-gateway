import assert from "node:assert/strict";
import { createServer } from "node:http";
import {
  mkdtemp,
  readFile,
  readlink,
  readdir,
  rm,
  stat,
} from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { isolatedTurn } from "../dist/providers/codex.js";

async function liveGroup(group) {
  const live = [];
  for (const pid of (await readdir("/proc")).filter((name) =>
    /^\d+$/.test(name),
  )) {
    try {
      const info = await readFile("/proc/" + pid + "/stat", "utf8");
      const [state, , pgid] = info.slice(info.lastIndexOf(")") + 2).split(" ");
      if (Number(pgid) === group && state !== "Z")
        live.push(await readlink("/proc/" + pid + "/exe"));
    } catch (error) {
      if (error.code !== "ENOENT" && error.code !== "ESRCH") throw error;
    }
  }
  return live;
}
const requested = Promise.withResolvers();
const server = createServer((req) => {
  req.resume();
  requested.resolve();
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const home = await mkdtemp("/tmp/gateway-cancel-proof-");
const stop = new AbortController();
const signal = AbortSignal.any([stop.signal, AbortSignal.timeout(20000)]);
try {
  const turn = isolatedTurn(
    home,
    {
      prompt: String(server.address().port),
      model: "gpt-5.3-codex",
      maxBytes: 200,
    },
    { requestId: "smoke", signal, deadline: Date.now() + 20000 },
    new URL("file:///tmp/gateway-cancel-worker.mjs"),
  );
  const outcome = turn.then(
    () => {
      throw Error("Unexpected completed turn");
    },
    (error) => error,
  );
  await Promise.race([
    requested.promise,
    outcome.then(() => {
      throw Error("Worker stopped before local request");
    }),
  ]);
  const { pid, scratch } = JSON.parse(
    await readFile(home + "/worker.json", "utf8"),
  );
  assert.ok(
    (await liveGroup(pid)).some((path) => path.endsWith("/codex")),
    "Native Codex must be running before cancellation",
  );
  stop.abort();
  assert.equal(await outcome, signal.reason);
  for (let i = 0; i < 50 && (await liveGroup(pid)).length; i++) await delay(10);
  assert.deepEqual(await liveGroup(pid), []);
  await assert.rejects(stat(scratch), { code: "ENOENT" });
  console.log(
    "Active native Codex process group terminated and scratch removed",
  );
} finally {
  stop.abort();
  server.closeAllConnections();
  server.close();
  await rm(home, { recursive: true, force: true });
}
