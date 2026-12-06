import { expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
import { Admission } from "../src/admission.js";
import { authenticator, readLimits } from "../src/security.js";
import { createApp } from "../src/app.js";
it("holds an aborted slot until work terminates and removes cancelled queued work", async () => {
  const q = new Admission(readLimits('{"active":1,"waiting":1}'));
  const host = new AbortController(),
    disconnected = new AbortController();
  const finish = Promise.withResolvers<void>();
  const start = vi.fn();
  const running = q.run("1", host.signal, async () => finish.promise);
  const queued = q.run("2", disconnected.signal, start);
  await expect(q.run("3", host.signal, start)).rejects.toMatchObject({
    code: "QUEUE_FULL",
  });
  disconnected.abort();
  await expect(queued).rejects.toMatchObject({ code: "DEADLINE_EXCEEDED" });
  host.abort();
  const later = q.run("4", new AbortController().signal, start);
  expect(start).not.toHaveBeenCalled();
  finish.resolve();
  await expect(running).rejects.toMatchObject({ code: "DEADLINE_EXCEEDED" });
  await later;
  expect(start).toHaveBeenCalledOnce();
});
it("expires queued and active work and rejects admission on shutdown", async () => {
  vi.useFakeTimers();
  try {
    const q = new Admission(
      readLimits('{"active":1,"queueMs":5,"executionMs":10}'),
    );
    const signal = new AbortController().signal;
    const one = q.run(
      "a",
      signal,
      (ctx) =>
        new Promise((_, reject) =>
          ctx.signal.addEventListener("abort", () => reject(ctx.signal.reason)),
        ),
    );
    const two = q.run("b", signal, vi.fn());
    const checks = Promise.all([
      expect(one).rejects.toMatchObject({ code: "DEADLINE_EXCEEDED" }),
      expect(two).rejects.toMatchObject({ code: "DEADLINE_EXCEEDED" }),
    ]);
    await vi.advanceTimersByTimeAsync(11);
    await checks;
    await expect(
      q.run("fail", signal, async () => {
        throw Error("fixture");
      }),
    ).rejects.toThrow("fixture");
    const active = q.run(
      "c",
      signal,
      (ctx) =>
        new Promise((_, reject) =>
          ctx.signal.addEventListener("abort", () => reject(ctx.signal.reason)),
        ),
    );
    const waiting = q.run("d", signal, vi.fn());
    q.shutdown();
    for (const p of [active, waiting, q.run("e", signal, vi.fn())])
      await expect(p).rejects.toMatchObject({ code: "PROVIDER_NOT_READY" });
  } finally {
    vi.useRealTimers();
  }
});
it("derives permissions from the bearer token and rejects oversized input", async () => {
  const token = randomBytes(32).toString("hex");
  const clients = JSON.stringify([
    { id: "local", token, operations: ["text"] },
  ]);
  expect(() =>
    authenticator('[{"id":"local","token":"short","operations":[]}]'),
  ).toThrow("Invalid GATEWAY_CLIENTS");
  const app = createApp({
    clients,
    limits: readLimits('{"promptBytes":4,"bodyBytes":128}'),
  });
  try {
    for (const [op, authorization, prompt, status] of [
      ["text", "Bearer wrong", "x", 401],
      ["image", "Bearer " + token, "x", 403],
      ["text", "Bearer " + token, "12345", 413],
      ["text", "Bearer " + token, "x".repeat(200), 413],
    ] as const) {
      const r = await app.inject({
        method: "POST",
        url: "/api/v1/generate/" + op,
        headers: { authorization, "x-client-id": "operator" },
        payload: { prompt },
      });
      expect(r.statusCode).toBe(status);
      expect(r.body).not.toContain(token);
    }
  } finally {
    await app.close();
  }
});

it("logs authenticated metadata while excluding tokens and payloads", async () => {
  const token = randomBytes(32).toString("hex");
  const lines: string[] = [];
  const { Writable } = await import("node:stream");
  const stream = new Writable({
    write(chunk, _encoding, done) {
      lines.push(String(chunk));
      done();
    },
  });
  const app = createApp({
    clients: JSON.stringify([{ id: "fixture", token, operations: ["text"] }]),
    log: { stream },
  });
  try {
    const r = await app.inject({
      method: "POST",
      url: "/api/v1/generate/text",
      headers: { authorization: "Bearer " + token },
      payload: { prompt: "payload-sentinel" },
    });
    const logs = lines.join("");
    expect(logs).toContain(r.json().error.requestId);
    expect(logs).toContain("fixture");
    expect(logs).not.toContain(token);
    expect(logs).not.toContain("payload-sentinel");
  } finally {
    await app.close();
  }
});

it("shares two default slots and queues the third until completion", async () => {
  const q = new Admission(readLimits());
  const gate = Promise.withResolvers<void>();
  const work = vi.fn(() => gate.promise);
  const signal = new AbortController().signal;
  const calls = ["a", "b", "c"].map((id) => q.run(id, signal, work));
  expect(work).toHaveBeenCalledTimes(2);
  gate.resolve();
  await Promise.all(calls);
  expect(work).toHaveBeenCalledTimes(3);
});

it("waits for provider cleanup when shutting down", async () => {
  const q = new Admission(readLimits()),
    release = Promise.withResolvers<void>();
  const work = q.run(
    "active",
    new AbortController().signal,
    async () => release.promise,
  );
  const checked = expect(work).rejects.toMatchObject({
    code: "PROVIDER_NOT_READY",
  });
  const finished = vi.fn();
  const stopped = q.shutdown().then(finished);
  await Promise.resolve();
  expect(finished).not.toHaveBeenCalled();
  release.resolve();
  await checked;
  await stopped;
  expect(finished).toHaveBeenCalledOnce();
});
