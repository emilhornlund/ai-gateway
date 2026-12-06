import { GatewayError } from "./contracts.js";
import type { Limits } from "./security.js";
import type { ExecutionContext } from "./registry.js";
/** Check at asynchronous boundaries where an expired timer may still be pending. */
export function checkExecution(context: ExecutionContext): void {
  context.signal.throwIfAborted();
  if (Date.now() >= context.deadline)
    throw new GatewayError("DEADLINE_EXCEEDED");
}
type Waiter = { start: () => void; cancel: () => void };
/** Owns FIFO admission and retains each execution slot through adapter cleanup. */
export class Admission {
  private readonly active = new Set<AbortController>();
  private readonly waiting = new Set<Waiter>();
  private closed = false;
  private readonly drained = Promise.withResolvers<void>();
  constructor(private readonly limits: Limits) {}
  /** Checks capacity synchronously before a new durable job is committed. */
  assertCapacity() {
    if (this.closed) throw new GatewayError("PROVIDER_NOT_READY");
    if (
      this.active.size >= this.limits.active &&
      this.waiting.size >= this.limits.waiting
    )
      throw new GatewayError("QUEUE_FULL");
  }
  async run<T>(
    requestId: string,
    client: AbortSignal,
    work: (ctx: ExecutionContext) => Promise<T>,
    onAdmit?: (queued: boolean) => void,
    durableDeadline?: number,
  ): Promise<T> {
    if (this.closed) throw new GatewayError("PROVIDER_NOT_READY");
    client.throwIfAborted();
    const controller = new AbortController();
    const queued = this.active.size >= this.limits.active;
    if (!queued) this.active.add(controller);
    else {
      if (
        durableDeadline === undefined &&
        this.waiting.size >= this.limits.waiting
      )
        throw new GatewayError("QUEUE_FULL");
      await new Promise<void>((resolve, reject) => {
        const expiresAt = durableDeadline ?? Date.now() + this.limits.queueMs;
        const cleanup = () => {
          clearTimeout(timer);
          client.removeEventListener("abort", cancel);
          this.waiting.delete(waiter);
        };
        const cancel = () => {
          cleanup();
          reject(
            new GatewayError(
              this.closed ? "PROVIDER_NOT_READY" : "DEADLINE_EXCEEDED",
            ),
          );
        };
        const waiter = {
          start: () => {
            if (Date.now() >= expiresAt) {
              cancel();
              return;
            }
            cleanup();
            this.active.add(controller);
            resolve();
          },
          cancel,
        };
        const timer = setTimeout(cancel, Math.max(0, expiresAt - Date.now()));
        this.waiting.add(waiter);
        client.addEventListener("abort", cancel, { once: true });
      });
    }
    const deadline = Date.now() + this.limits.executionMs;
    const abort = () => controller.abort(new GatewayError("DEADLINE_EXCEEDED"));
    const timer = setTimeout(abort, this.limits.executionMs);
    client.addEventListener("abort", abort, { once: true });
    const context = { requestId, signal: controller.signal, deadline };
    try {
      onAdmit?.(queued);
      if (client.aborted) abort();
      checkExecution(context);
      const result = await work(context);
      checkExecution(context);
      return result;
    } catch (error) {
      checkExecution(context);
      throw error;
    } finally {
      clearTimeout(timer);
      client.removeEventListener("abort", abort);
      this.active.delete(controller);
      if (this.closed && this.active.size === 0) this.drained.resolve();
      for (const waiter of this.waiting) {
        waiter.start();
        if (this.active.size >= this.limits.active) break;
      }
    }
  }
  shutdown() {
    this.closed = true;
    for (const waiter of this.waiting) waiter.cancel();
    for (const controller of this.active)
      controller.abort(new GatewayError("PROVIDER_NOT_READY"));
    if (this.active.size === 0) this.drained.resolve();
    return this.drained.promise;
  }
}
