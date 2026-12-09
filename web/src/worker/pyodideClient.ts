import type { AnalysisBundle, PreflightResult } from "../shared/types/reportSchema";
import type { PipelineStageEvent, WorkerRequest, WorkerResponse } from "./protocol";

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (err: Error & { code?: string }) => void;
  timeoutId: ReturnType<typeof setTimeout>;
  onStageEvent?: (event: PipelineStageEvent) => void;
}

const DEFAULT_TIMEOUT_MS = 30000;

export class PyodideWorkerClient {
  private worker: Worker | null = null;
  private pending = new Map<string, PendingRequest>();
  private queue: Promise<void> = Promise.resolve();
  private reqCounter = 0;

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL("./pyodide.worker.ts", import.meta.url), {
        type: "module",
      });
      this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const msg = event.data;
        const entry = this.pending.get(msg.id);
        if (!entry) return;
        if (msg.type === "STAGE_EVENT") {
          entry.onStageEvent?.(msg.event);
          return;
        }
        clearTimeout(entry.timeoutId);
        this.pending.delete(msg.id);
        if (msg.type === "ERROR") {
          const err = new Error(msg.message) as Error & { code?: string };
          err.code = msg.errorCode;
          entry.reject(err);
        } else {
          entry.resolve(msg);
        }
      };
      this.worker.onerror = (ev) => {
        for (const [id, entry] of this.pending.entries()) {
          clearTimeout(entry.timeoutId);
          const err = new Error(ev.message || "Pyodide Worker crashed.") as Error & {
            code?: string;
          };
          err.code = "WORKER_CRASHED";
          entry.reject(err);
          this.pending.delete(id);
        }
      };
    }
    return this.worker;
  }

  private enqueue<T extends WorkerResponse>(
    buildReq: (id: string) => WorkerRequest,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    onStageEvent?: (event: PipelineStageEvent) => void
  ): Promise<T> {
    const task = this.queue.then(
      () =>
        new Promise<T>((resolve, reject) => {
          const id = `req-${++this.reqCounter}`;
          const worker = this.ensureWorker();
          const timeoutId = setTimeout(() => {
            this.pending.delete(id);
            this.terminate();
            const err = new Error(`Worker request timed out after ${timeoutMs}ms.`) as Error & {
              code?: string;
            };
            err.code = "WORKER_TIMEOUT";
            reject(err);
          }, timeoutMs);

          this.pending.set(id, {
            resolve: (val) => resolve(val as T),
            reject,
            timeoutId,
            onStageEvent,
          });
          worker.postMessage(buildReq(id));
        })
    );
    this.queue = task.then(
      () => undefined,
      () => undefined
    );
    return task;
  }

  async initEngine(
    baseUrl: string,
    onStageEvent?: (event: PipelineStageEvent) => void
  ): Promise<{ coreVersion: string; pythonVersion: string }> {
    const res = await this.enqueue<{
      id: string;
      type: "READY";
      coreVersion: string;
      pythonVersion: string;
    }>((id) => ({ id, type: "INIT_ENGINE", baseUrl }), 60000, onStageEvent);
    return { coreVersion: res.coreVersion, pythonVersion: res.pythonVersion };
  }

  async preflightPlan(
    rawBytes: Uint8Array,
    config?: Record<string, unknown>,
    onStageEvent?: (event: PipelineStageEvent) => void
  ): Promise<PreflightResult> {
    const res = await this.enqueue<{
      id: string;
      type: "PREFLIGHT_RESULT";
      payload: PreflightResult;
    }>(
      (id) => ({ id, type: "PREFLIGHT_PLAN", rawBytes, config }),
      DEFAULT_TIMEOUT_MS,
      onStageEvent
    );
    return res.payload;
  }

  async analyzePlan(
    rawBytes: Uint8Array,
    config?: Record<string, unknown>,
    onStageEvent?: (event: PipelineStageEvent) => void
  ): Promise<AnalysisBundle> {
    const res = await this.enqueue<{
      id: string;
      type: "ANALYSIS_RESULT";
      payload: AnalysisBundle;
    }>(
      (id) => ({ id, type: "ANALYZE_PLAN", rawBytes, config }),
      DEFAULT_TIMEOUT_MS,
      onStageEvent
    );
    return res.payload;
  }

  async simulateRemediation(
    rawBytes: Uint8Array,
    selectedControlIds: string[],
    config?: Record<string, unknown>,
    onStageEvent?: (event: PipelineStageEvent) => void
  ): Promise<AnalysisBundle> {
    const res = await this.enqueue<{
      id: string;
      type: "ANALYSIS_RESULT";
      payload: AnalysisBundle;
    }>(
      (id) => ({
        id,
        type: "SIMULATE_REMEDIATION",
        rawBytes,
        selectedControlIds,
        config,
      }),
      DEFAULT_TIMEOUT_MS,
      onStageEvent
    );
    return res.payload;
  }

  terminate(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}

export const pyodideClient = new PyodideWorkerClient();
