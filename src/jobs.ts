import { createHash, randomUUID } from "node:crypto";
import { closeSync, mkdirSync, openSync, statSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { GatewayError, type ErrorCode } from "./contracts.js";

export const queueLifetime = 15 * 60_000;
export const resultLifetime = 60 * 60_000;
const batch = 64;
export const jobState = z.enum([
  "queued",
  "running",
  "succeeded",
  "failed",
  "outcome_unknown",
]);
export const jobOperation = z.enum(["text", "structured"]);
type JobOperation = z.infer<typeof jobOperation>;
const summary = z.object({ jobId: z.string(), status: jobState });
const queued = z.object({
  jobId: z.string(),
  owner: z.string(),
  op: jobOperation,
  payload: z.string(),
  due: z.number(),
  reserve: z.number(),
});

function normalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => [k, normalize(v)]),
    );
  }
  return value;
}

/** Reserve payload space plus room for SQLite overflow pages and metadata. */
export function resultReservation(bytes: number) {
  return Math.ceil(bytes * 1.02) + 16384;
}

/** Fingerprints validated JSON including operation, independent of object key order. */
export function fingerprint(op: JobOperation, body: unknown) {
  return createHash("sha256")
    .update(JSON.stringify([op, normalize(body)]))
    .digest("hex");
}

/** One SQLite connection owns the store for its lifetime; OS locks release on process death. */
export class JobStore {
  private db: DatabaseSync;
  private timer: NodeJS.Timeout | undefined;
  private more: NodeJS.Immediate | undefined;
  private removed = 0;
  private readonly now: () => number;
  private readonly budget: number;
  constructor(
    directory: string,
    options: {
      budget?: number;
      now?: () => number;
      report?: (stats: ReturnType<JobStore["stats"]>) => void;
    } = {},
  ) {
    this.now = options.now ?? Date.now;
    this.budget = z
      .int()
      .min(1024 * 1024)
      .max(2 ** 40)
      .parse(options.budget ?? 256 * 1024 * 1024);
    if (!isAbsolute(directory))
      throw new Error("GATEWAY_JOBS_DIR must be absolute");
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const dir = statSync(directory);
    if ((dir.mode & 0o077) !== 0 || dir.uid !== process.getuid?.())
      throw new Error(
        "Job directory must be private and owned by the service user",
      );
    const file = join(directory, "jobs.sqlite");
    closeSync(openSync(file, "a", 0o600));
    this.db = new DatabaseSync(file);
    try {
      this.db
        .exec(`PRAGMA locking_mode=EXCLUSIVE; PRAGMA auto_vacuum=INCREMENTAL; PRAGMA journal_mode=WAL;
        PRAGMA synchronous=FULL; PRAGMA secure_delete=ON; BEGIN EXCLUSIVE;
        CREATE TABLE IF NOT EXISTS jobs (
          seq INTEGER PRIMARY KEY, jobId TEXT NOT NULL UNIQUE, owner TEXT NOT NULL, key TEXT NOT NULL,
          fingerprint TEXT NOT NULL, op TEXT NOT NULL, status TEXT NOT NULL, due INTEGER NOT NULL,
          expires INTEGER, payload TEXT, result TEXT, error TEXT, reserve INTEGER NOT NULL,
          UNIQUE(owner,key));
        CREATE INDEX IF NOT EXISTS jobs_expiry ON jobs(expires);
        CREATE INDEX IF NOT EXISTS jobs_queue ON jobs(status,due);
        COMMIT;`);
      this.db.exec(
        `PRAGMA max_page_count=${Math.floor(this.budget / this.scalar("PRAGMA page_size"))}`,
      );
      this.db
        .prepare(
          "UPDATE jobs SET status='outcome_unknown',payload=NULL,reserve=0,expires=? WHERE status='running'",
        )
        .run(this.now() + resultLifetime);
      this.maintain();
      this.timer = setInterval(() => {
        this.maintain();
        options.report?.(this.stats());
      }, 60_000).unref();
    } catch (error) {
      this.db.close();
      throw error;
    }
  }
  private scalar(sql: string) {
    const row = this.db.prepare(sql).get();
    return Number(row && Object.values(row)[0]);
  }
  private expireQueue() {
    this.db
      .prepare(
        "UPDATE jobs SET status='failed',error='QUEUE_EXPIRED',payload=NULL,reserve=0,expires=due+? WHERE status='queued' AND due<=?",
      )
      .run(resultLifetime, this.now());
  }
  private purge() {
    const n = Number(
      this.db
        .prepare(
          "DELETE FROM jobs WHERE seq IN (SELECT seq FROM jobs WHERE expires<=? ORDER BY expires LIMIT ?)",
        )
        .run(this.now(), batch).changes,
    );
    this.removed += n;
    return n;
  }
  private maintain() {
    this.expireQueue();
    const deleted = this.purge();
    this.db.exec(
      "PRAGMA incremental_vacuum(128); PRAGMA wal_checkpoint(TRUNCATE)",
    );
    if (deleted === batch && !this.more)
      this.more = setImmediate(() => {
        this.more = undefined;
        this.maintain();
      }).unref();
  }
  /** Aggregate maintenance telemetry contains no client or job identifiers. */
  stats() {
    const page = this.scalar("PRAGMA page_size");
    const databaseBytes = page * this.scalar("PRAGMA page_count");
    return {
      databaseBytes,
      usedBytes: databaseBytes - page * this.scalar("PRAGMA freelist_count"),
      reservedBytes: this.scalar(
        "SELECT coalesce(sum(reserve),0) FROM jobs WHERE reserve>0",
      ),
      deleted: this.removed,
      counts: this.db
        .prepare("SELECT status,count(*) AS count FROM jobs GROUP BY status")
        .all(),
    };
  }
  lookup(owner: string, key: string, hash: string) {
    this.expireQueue();
    const row = this.db
      .prepare(
        "SELECT jobId,status,fingerprint FROM jobs WHERE owner=? AND key=? AND (expires IS NULL OR expires>?)",
      )
      .get(owner, key, this.now());
    if (!row) return;
    if (row.fingerprint !== hash)
      throw new GatewayError("IDEMPOTENCY_CONFLICT");
    return summary.parse(row);
  }
  /** Commit payload and result reservation together before the caller acknowledges acceptance. */
  submit(
    owner: string,
    key: string,
    hash: string,
    op: JobOperation,
    prepare: () => { payload: string; outputBytes: number },
  ) {
    const previous = this.lookup(owner, key, hash);
    if (previous) return { job: previous, created: false };
    const { payload, outputBytes } = prepare();
    return {
      job: this.insert(owner, key, hash, op, payload, outputBytes),
      created: true,
    };
  }
  private insert(
    owner: string,
    key: string,
    hash: string,
    op: JobOperation,
    payload: string,
    outputBytes: number,
  ) {
    const jobId = randomUUID();
    // Allow room for SQLite overflow pages, row metadata and index updates.
    const reserve = resultReservation(outputBytes);
    const needed =
      reserve + Math.ceil(Buffer.byteLength(payload) * 1.02) + 32768;
    const fits = () => {
      const s = this.stats();
      return s.usedBytes + s.reservedBytes + needed <= this.budget;
    };
    if (!fits()) {
      while (this.purge() === batch) {
        /* each deletion transaction is bounded */
      }
      if (!fits()) throw new GatewayError("JOB_STORAGE_FULL");
    }
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.removed += Number(
        this.db
          .prepare("DELETE FROM jobs WHERE owner=? AND key=? AND expires<=?")
          .run(owner, key, this.now()).changes,
      );
      this.db
        .prepare(
          "INSERT INTO jobs(jobId,owner,key,fingerprint,op,status,due,payload,reserve) VALUES(?,?,?,?,?,'queued',?,?,?)",
        )
        .run(
          jobId,
          owner,
          key,
          hash,
          op,
          this.now() + queueLifetime,
          payload,
          reserve,
        );
      this.db.exec("COMMIT");
    } catch (error) {
      if (this.db.isTransaction) this.db.exec("ROLLBACK");
      throw error;
    }
    return { jobId, status: "queued" as const };
  }
  pending() {
    this.expireQueue();
    return this.db
      .prepare(
        "SELECT jobId,owner,op,payload,due,reserve FROM jobs WHERE status='queued' ORDER BY seq",
      )
      .all()
      .map((row) => queued.parse(row));
  }
  claim(id: string) {
    this.expireQueue();
    return (
      this.db
        .prepare(
          "UPDATE jobs SET status='running' WHERE jobId=? AND status='queued' AND due>?",
        )
        .run(id, this.now()).changes === 1
    );
  }
  finish(
    id: string,
    outcome: { result: unknown } | { error: ErrorCode } | { unknown: true },
  ) {
    const status =
      "result" in outcome
        ? "succeeded"
        : "error" in outcome
          ? "failed"
          : "outcome_unknown";
    this.db
      .prepare(
        "UPDATE jobs SET status=?,result=?,error=?,payload=NULL,reserve=0,expires=? WHERE jobId=? AND status='running'",
      )
      .run(
        status,
        "result" in outcome ? JSON.stringify(outcome.result) : null,
        "error" in outcome ? outcome.error : null,
        this.now() + resultLifetime,
        id,
      );
  }
  poll(owner: string, id: string) {
    this.expireQueue();
    const row = this.db
      .prepare(
        "SELECT jobId,status,op,result,error FROM jobs WHERE owner=? AND jobId=? AND (expires IS NULL OR expires>?)",
      )
      .get(owner, id, this.now());
    if (!row) throw new GatewayError("JOB_NOT_FOUND");
    return {
      ...summary.parse(row),
      operation: jobOperation.parse(row.op),
      ...(typeof row.result === "string"
        ? { result: JSON.parse(row.result) as unknown }
        : {}),
      ...(typeof row.error === "string" ? { error: { code: row.error } } : {}),
    };
  }
  close() {
    clearInterval(this.timer);
    clearImmediate(this.more);
    this.db.close();
  }
}
