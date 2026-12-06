import { expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { JobStore, fingerprint } from "../src/jobs.js";
import { JobScheduler } from "../src/job-scheduler.js";
import { Admission } from "../src/admission.js";
import { readLimits } from "../src/security.js";
import { Registry, readRoutes } from "../src/registry.js";
it("shares FIFO slots, deduplicates at capacity and rechecks authorization at dispatch", async () => {
  const dir = mkdtempSync(join(tmpdir(), "job-schedule-"));
  const store = new JobStore(dir);
  const limits = readLimits('{"active":1,"waiting":1}'),
    admission = new Admission(limits);
  const gate = Promise.withResolvers<void>();
  const text = vi.fn(async () => ({ data: { text: "fixture" } }));
  const registry = new Registry(
    readRoutes('{"text":{"provider":"codex","model":"fixture"}}'),
    { codex: { ready: async () => true, text } },
  );
  let allowed = true;
  const scheduler = new JobScheduler(
    store,
    admission,
    registry,
    limits,
    () => allowed,
  );
  try {
    const active = admission.run(
      "sync",
      new AbortController().signal,
      () => gate.promise,
    );
    const job = scheduler.submit("owner", "key", "text", { prompt: "one" });
    expect(scheduler.submit("owner", "key", "text", { prompt: "one" })).toEqual(
      job,
    );
    expect(() =>
      scheduler.submit("owner", "next", "text", { prompt: "other" }),
    ).toThrow("QUEUE_FULL");
    allowed = false;
    gate.resolve();
    await active;
    await vi.waitFor(() =>
      expect(store.poll("owner", job.jobId).error?.code).toBe("FORBIDDEN"),
    );
    expect(text).not.toHaveBeenCalled();
  } finally {
    gate.resolve();
    await scheduler.shutdown();
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
it("recovers queued work once and refuses a removed route", async () => {
  const dir = mkdtempSync(join(tmpdir(), "job-recover-"));
  let store = new JobStore(dir);
  const persist = (model: string) =>
    store.submit(
      "owner",
      model,
      fingerprint("text", { prompt: model }),
      "text",
      () => ({
        payload: JSON.stringify({
          prompt: model,
          route: { model, provider: "codex" },
        }),
        outputBytes: 20000,
      }),
    ).job;
  const good = persist("fixture"),
    bad = persist("gone");
  store.close();
  store = new JobStore(dir);
  const text = vi.fn(async () => ({ data: { text: "ok" } }));
  const registry = new Registry(
    readRoutes('{"text":{"provider":"codex","model":"fixture"}}'),
    { codex: { ready: async () => true, text } },
  );
  const limits = readLimits(),
    scheduler = new JobScheduler(
      store,
      new Admission(limits),
      registry,
      limits,
      () => true,
    );
  try {
    await vi.waitFor(() =>
      expect(store.poll("owner", good.jobId).status).toBe("succeeded"),
    );
    expect(store.poll("owner", bad.jobId).status).toBe("failed");
    expect(text).toHaveBeenCalledOnce();
  } finally {
    await scheduler.shutdown();
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
