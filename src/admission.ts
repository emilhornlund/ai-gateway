import { GatewayError } from "./contracts.js";
import type { Limits } from "./security.js";
import type { ExecutionContext } from "./registry.js";
type Waiter = { start: () => void; cancel: () => void };
/** Owns FIFO admission and retains each execution slot through adapter cleanup. */
export class Admission {
  private readonly active = new Set<AbortController>();
  private readonly waiting = new Set<Waiter>();
  private closed = false;
  constructor(private readonly limits: Limits) {}
  async run<T>(
    requestId: string,
    client: AbortSignal,
    work: (ctx: ExecutionContext) => Promise<T>,
    onAdmit?: (queued: boolean) => void,
  ): Promise<T> {
    if (this.closed) throw new GatewayError("PROVIDER_NOT_READY");
    client.throwIfAborted();
    const controller = new AbortController();
    const queued = this.active.size >= this.limits.active;
    if (!queued) this.active.add(controller);
    else {
      if (this.waiting.size >= this.limits.waiting)
        throw new GatewayError("QUEUE_FULL");
      await new Promise<void>((resolve, reject) => {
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
            cleanup();
            this.active.add(controller);
            resolve();
          },
          cancel,
        };
        const timer = setTimeout(cancel, this.limits.queueMs);
        this.waiting.add(waiter);
        client.addEventListener("abort", cancel, { once: true });
      });
    }
    const deadline = Date.now() + this.limits.executionMs;
    const abort = () => controller.abort(new GatewayError("DEADLINE_EXCEEDED"));
    const timer = setTimeout(abort, this.limits.executionMs);
    client.addEventListener("abort", abort, { once: true });
    try {
      onAdmit?.(queued);
      if (client.aborted) abort();
      controller.signal.throwIfAborted();
      const result = await work({
        requestId,
        signal: controller.signal,
        deadline,
      });
      controller.signal.throwIfAborted();
      return result;
    } catch (error) {
      controller.signal.throwIfAborted();
      throw error;
    } finally {
      clearTimeout(timer);
      client.removeEventListener("abort", abort);
      this.active.delete(controller);
      this.waiting.values().next().value?.start();
    }
  }
  shutdown() {
    this.closed = true;
    for (const waiter of this.waiting) waiter.cancel();
    for (const controller of this.active)
      controller.abort(new GatewayError("PROVIDER_NOT_READY"));
  }
}
