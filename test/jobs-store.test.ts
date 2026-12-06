import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync, statSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  JobStore,
  fingerprint,
  queueLifetime,
  resultLifetime,
} from "../src/jobs.js";
let dir: string, store: JobStore;
const snapshot = () =>
  ["jobs.sqlite", "jobs.sqlite-wal"].map((name) =>
    existsSync(join(dir, name)) ? statSync(join(dir, name)).size : 0,
  );
beforeEach(() => {
  vi.useFakeTimers();
  dir = mkdtempSync(join(tmpdir(), "gateway-jobs-"));
  store = new JobStore(dir, { budget: 1024 * 1024 });
});
afterEach(() => {
  store.close();
  vi.useRealTimers();
  rmSync(dir, { recursive: true, force: true });
});
const add = (key: string, bytes = 10000) =>
  store.submit("owner", key, "hash", "text", () => ({
    payload: "sensitive",
    outputBytes: bytes,
  })).job;
it("deduplicates before capacity checks and enforces owner, conflict and exclusive access", () => {
  expect(fingerprint("text", { a: 1, b: 2 })).toBe(
    fingerprint("text", { b: 2, a: 1 }),
  );
  expect(fingerprint("structured", { a: 1 })).not.toBe(
    fingerprint("text", { a: 1 }),
  );
  const job = add("key");
  expect(add("key", 2 ** 30)).toEqual(job);
  expect(() => add("other", 2 ** 30)).toThrow("JOB_STORAGE_FULL");
  expect(() => store.lookup("owner", "key", "different")).toThrow(
    "IDEMPOTENCY_CONFLICT",
  );
  expect(() => store.poll("other", job.jobId)).toThrow("JOB_NOT_FOUND");
  expect(() => new JobStore(dir)).toThrow();
});
it("clears payload on terminal transition, expires queued work and recovers after offline expiry", () => {
  const done = add("done"),
    running = add("running"),
    late = add("late");
  expect(store.claim(done.jobId)).toBe(true);
  store.finish(done.jobId, { result: { value: "done" } });
  expect(store.claim(running.jobId)).toBe(true);
  const started = Date.now();
  vi.setSystemTime(started + queueLifetime);
  expect(store.claim(late.jobId)).toBe(false);
  expect(store.poll("owner", late.jobId).error?.code).toBe("QUEUE_EXPIRED");
  store.close();
  vi.setSystemTime(started + queueLifetime + resultLifetime);
  store = new JobStore(dir);
  expect(store.stats().deleted).toBe(2);
  expect(store.poll("owner", running.jobId).status).toBe("outcome_unknown");
  expect(add("done").jobId).not.toBe(done.jobId);
});
it("automatically removes idle rows and reclaims database and WAL space across fill cycles", async () => {
  for (let cycle = 0; cycle < 4; cycle++) {
    for (let i = 0; i < 8; i++) {
      const { jobId } = add(String(i), 64000);
      expect(store.claim(jobId)).toBe(true);
      store.finish(jobId, { result: "x".repeat(60000) });
    }
    const before = store.stats().databaseBytes;
    expect(snapshot()[1]).toBeGreaterThan(0);
    vi.setSystemTime(Date.now() + resultLifetime);
    await vi.advanceTimersByTimeAsync(60000);
    expect(store.stats().counts).toEqual([]);
    expect(store.stats().deleted).toBe(8 * (cycle + 1));
    expect(snapshot()[0]).toBeLessThan(before);
    expect(snapshot()[1]).toBe(0);
  }
});

it("purges a multi-batch idle backlog while preserving pending work and live terminal results", async () => {
  for (let i = 0; i < 150; i++) {
    const job = add("old" + i);
    store.claim(job.jobId);
    store.finish(job.jobId, { result: "expired" });
  }
  vi.setSystemTime(Date.now() + resultLifetime - 60_000);
  const queued = add("queued"),
    running = add("running"),
    done = add("done");
  store.claim(running.jobId);
  store.claim(done.jobId);
  store.finish(done.jobId, { result: "retained" });
  await vi.advanceTimersByTimeAsync(60_005);
  expect(store.stats().deleted).toBe(150);
  expect(store.poll("owner", queued.jobId).status).toBe("queued");
  expect(store.poll("owner", running.jobId).status).toBe("running");
  expect(store.poll("owner", done.jobId).result).toBe("retained");
  store.close();
  const db = new DatabaseSync(join(dir, "jobs.sqlite"), { readOnly: true });
  try {
    expect(
      db
        .prepare("SELECT payload,reserve FROM jobs WHERE jobId=?")
        .get(done.jobId),
    ).toMatchObject({ payload: null, reserve: 0 });
    expect(db.prepare("SELECT count(*) AS n FROM jobs").get()?.n).toBe(3);
  } finally {
    db.close();
    store = new JobStore(dir);
  }
});
