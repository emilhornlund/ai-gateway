import { z } from "zod";
import { GatewayError, type Operation } from "./contracts.js";
import { JobStore, fingerprint, resultReservation } from "./jobs.js";
import { Admission } from "./admission.js";
import { prepareGeneration } from "./generation.js";
import type { Registry } from "./registry.js";
import type { Limits } from "./security.js";
type Pending = ReturnType<JobStore["pending"]>[number];

/** Bridges durable acceptance to the same FIFO and provider execution used by synchronous calls. */
export class JobScheduler {
  private work = new Set<Promise<void>>();
  private closing = false;
  constructor(
    readonly store: JobStore,
    private admission: Admission,
    private registry: Registry,
    private limits: Limits,
    private permits: (owner: string, op: Operation) => boolean,
  ) {
    for (const job of store.pending()) this.schedule(job);
  }

  submit(owner: string, key: string, op: "text" | "structured", body: unknown) {
    if (this.closing) throw new GatewayError("PROVIDER_NOT_READY");
    if (!this.permits(owner, op)) throw new GatewayError("FORBIDDEN");
    const { job, created } = this.store.submit(
      owner,
      key,
      fingerprint(op, body),
      op,
      () => {
        const prepared = prepareGeneration(
          op,
          body,
          this.registry,
          this.limits,
        );
        this.admission.assertCapacity();
        const request = z.record(z.string(), z.unknown()).parse(body);
        const route = {
          provider: prepared.route.provider,
          model: prepared.route.model,
        };
        return {
          payload: JSON.stringify({ ...request, route }),
          outputBytes: this.limits.outputBytes,
        };
      },
    );
    if (created) {
      const pending = this.store
        .pending()
        .find((row) => row.jobId === job.jobId);
      if (pending) this.schedule(pending);
    }
    return job;
  }

  private schedule(job: Pending) {
    let started = false;
    const task = this.admission
      .run(
        job.jobId,
        new AbortController().signal,
        async (ctx) => {
          // claim compares the durable queue deadline again, including at a late slot handoff.
          started = this.store.claim(job.jobId);
          if (!started) throw new GatewayError("QUEUE_EXPIRED");
          if (!this.permits(job.owner, job.op))
            throw new GatewayError("FORBIDDEN");
          const prepared = prepareGeneration(
            job.op,
            JSON.parse(job.payload),
            this.registry,
            this.limits,
          );
          const result = await prepared.run(ctx);
          const size = Buffer.byteLength(JSON.stringify(result));
          if (
            size > this.limits.outputBytes ||
            resultReservation(size) > job.reserve
          )
            throw new GatewayError("INVALID_OUTPUT");
          return result;
        },
        undefined,
        job.due,
      )
      .then(
        (result) => {
          this.store.finish(job.jobId, { result });
        },
        (error) => {
          if (!started) return; // Queued rows survive shutdown. Expiry is enforced by the store.
          this.store.finish(
            job.jobId,
            this.closing
              ? { unknown: true }
              : {
                  error:
                    error instanceof GatewayError
                      ? error.code
                      : "INTERNAL_ERROR",
                },
          );
        },
      );
    this.work.add(task);
    void task.then(
      () => this.work.delete(task),
      () => this.work.delete(task),
    );
  }

  /** Stop dispatch, abort active work and wait for its terminal write before closing SQLite. */
  async shutdown() {
    this.closing = true;
    await this.admission.shutdown();
    await Promise.all(this.work);
  }
}
