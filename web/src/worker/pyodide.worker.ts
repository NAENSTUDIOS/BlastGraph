import type { PipelineStageEvent, WorkerRequest, WorkerResponse } from "./protocol";

interface PyodideInstance {
  FS: {
    writeFile: (path: string, data: Uint8Array) => void;
    mkdirTree: (path: string) => void;
  };
  globals: {
    set: (name: string, val: unknown) => void;
    delete: (name: string) => void;
  };
  runPythonAsync: (code: string) => Promise<unknown>;
}

let pyodideInstance: PyodideInstance | null = null;
let initialized = false;

function postStage(reqId: string, event: PipelineStageEvent): void {
  const msg: WorkerResponse = { id: reqId, type: "STAGE_EVENT", event };
  self.postMessage(msg);
}

async function initEngine(
  reqId: string,
  baseUrl: string
): Promise<{ coreVersion: string; pythonVersion: string }> {
  const startedIso = new Date().toISOString();
  const t0 = performance.now();

  if (initialized && pyodideInstance) {
    postStage(reqId, {
      stageId: "wasm_boot",
      order: 1,
      label: "Offline WASM Engine",
      status: "COMPLETED",
      startedAtIso: startedIso,
      finishedAtIso: new Date().toISOString(),
      durationMs: Number((performance.now() - t0).toFixed(3)),
      summary: "Local Pyodide WASM engine and blastgraph-core wheel already active.",
    });
    const infoJson = (await pyodideInstance.runPythonAsync(
      `import json, sys, blastgraph; json.dumps({"coreVersion": blastgraph.CORE_VERSION, "pythonVersion": sys.version.split()[0]})`
    )) as string;
    return JSON.parse(infoJson);
  }

  postStage(reqId, {
    stageId: "wasm_boot",
    order: 1,
    label: "Offline WASM Engine",
    status: "RUNNING",
    startedAtIso: startedIso,
    summary: "Loading bundled local Pyodide runtime and extracting blastgraph_core wheel.",
  });

  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const pyodideUrl = `${normalizedBase}pyodide/pyodide.mjs`;
  const wheelUrl = `${normalizedBase}wheels/blastgraph_core-1.0.0-py3-none-any.whl`;

  const pyodideModule = (await import(/* @vite-ignore */ pyodideUrl)) as {
    loadPyodide: (opts: { indexURL: string }) => Promise<PyodideInstance>;
  };

  const pyodide = await pyodideModule.loadPyodide({
    indexURL: `${normalizedBase}pyodide/`,
  });

  const wheelResponse = await fetch(wheelUrl);
  if (!wheelResponse.ok) {
    throw new Error(`Failed to fetch bundled blastgraph_core wheel (${wheelResponse.status}).`);
  }
  const wheelBytes = new Uint8Array(await wheelResponse.arrayBuffer());

  pyodide.FS.mkdirTree("/lib/blastgraph_wheel");
  pyodide.FS.writeFile("/tmp/blastgraph_core-1.0.0-py3-none-any.whl", wheelBytes);

  const bootResultJson = (await pyodide.runPythonAsync(`
import json
import sys
import zipfile

with zipfile.ZipFile("/tmp/blastgraph_core-1.0.0-py3-none-any.whl", "r") as zf:
    zf.extractall("/lib/blastgraph_wheel")

if "/lib/blastgraph_wheel" not in sys.path:
    sys.path.insert(0, "/lib/blastgraph_wheel")

import blastgraph
from blastgraph.api import analyze_plan_bytes, preflight_plan_bytes, simulate_remediation_bytes

json.dumps({
    "coreVersion": blastgraph.CORE_VERSION,
    "pythonVersion": sys.version.split()[0],
})
`)) as string;

  pyodideInstance = pyodide;
  initialized = true;
  const info = JSON.parse(bootResultJson) as { coreVersion: string; pythonVersion: string };
  postStage(reqId, {
    stageId: "wasm_boot",
    order: 1,
    label: "Offline WASM Engine",
    status: "COMPLETED",
    startedAtIso: startedIso,
    finishedAtIso: new Date().toISOString(),
    durationMs: Number((performance.now() - t0).toFixed(3)),
    summary: `Loaded Python ${info.pythonVersion} and blastgraph-core v${info.coreVersion} from local assets.`,
    metrics: { core_version: info.coreVersion, wheel_bytes: wheelBytes.byteLength },
  });
  return info;
}

async function runFixedApi(
  reqId: string,
  fnName: "preflight_plan_bytes" | "analyze_plan_bytes" | "simulate_remediation_bytes",
  rawBytes: Uint8Array,
  selectedControlIds?: string[],
  config?: Record<string, unknown>
): Promise<unknown> {
  if (!pyodideInstance || !initialized) {
    throw new Error("ENGINE_NOT_READY: Pyodide engine must be initialized first.");
  }

  // Pass strictly bounded primitive bytes/JSON strings and a scoped progress callback
  pyodideInstance.globals.set("_bg_input_bytes", rawBytes);
  pyodideInstance.globals.set("_bg_config_json", config ? JSON.stringify(config) : "");
  pyodideInstance.globals.set(
    "_bg_controls_json",
    selectedControlIds ? JSON.stringify(selectedControlIds) : "[]"
  );
  pyodideInstance.globals.set("_bg_emit_stage", (eventJson: string) => {
    try {
      const ev = JSON.parse(eventJson) as PipelineStageEvent;
      postStage(reqId, ev);
    } catch {
      // Ignore malformed stage payload cleanly
    }
  });

  try {
    const pyCode = `
import json
from blastgraph.api import analyze_plan_bytes, preflight_plan_bytes, simulate_remediation_bytes
from blastgraph.models import BlastGraphValidationError

_raw = bytes(_bg_input_bytes.to_py())
_cfg = json.loads(_bg_config_json) if _bg_config_json else None
_controls = json.loads(_bg_controls_json)

def _progress(ev):
    _bg_emit_stage(json.dumps(ev))

try:
    if "${fnName}" == "preflight_plan_bytes":
        _res = preflight_plan_bytes(_raw, _cfg, progress_callback=_progress)
    elif "${fnName}" == "simulate_remediation_bytes":
        _res = simulate_remediation_bytes(_raw, _controls, _cfg, progress_callback=_progress)
    else:
        _res = analyze_plan_bytes(_raw, _cfg, progress_callback=_progress)
    _out = json.dumps({"ok": True, "payload": _res})
except BlastGraphValidationError as exc:
    _out = json.dumps({"ok": False, "errorCode": exc.error_code.value, "message": exc.message})
except Exception:
    _out = json.dumps({"ok": False, "errorCode": "INTERNAL_ANALYSIS_ERROR", "message": "Analysis failed inside WASM runtime."})
_out
`;
    const serialized = (await pyodideInstance.runPythonAsync(pyCode)) as string;
    const parsed = JSON.parse(serialized) as
      | { ok: true; payload: unknown }
      | { ok: false; errorCode: string; message: string };

    if (!parsed.ok) {
      const err = new Error(parsed.message) as Error & { code?: string };
      err.code = parsed.errorCode;
      throw err;
    }
    return parsed.payload;
  } finally {
    pyodideInstance.globals.delete("_bg_input_bytes");
    pyodideInstance.globals.delete("_bg_config_json");
    pyodideInstance.globals.delete("_bg_controls_json");
    pyodideInstance.globals.delete("_bg_emit_stage");
  }
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  try {
    if (req.type === "INIT_ENGINE") {
      const info = await initEngine(req.id, req.baseUrl);
      const res: WorkerResponse = {
        id: req.id,
        type: "READY",
        coreVersion: info.coreVersion,
        pythonVersion: info.pythonVersion,
      };
      self.postMessage(res);
      return;
    }

    if (req.type === "PREFLIGHT_PLAN") {
      const payload = await runFixedApi(
        req.id,
        "preflight_plan_bytes",
        req.rawBytes,
        undefined,
        req.config
      );
      const res: WorkerResponse = {
        id: req.id,
        type: "PREFLIGHT_RESULT",
        payload: payload as never,
      };
      self.postMessage(res);
      return;
    }

    if (req.type === "ANALYZE_PLAN") {
      const payload = await runFixedApi(
        req.id,
        "analyze_plan_bytes",
        req.rawBytes,
        undefined,
        req.config
      );
      const res: WorkerResponse = {
        id: req.id,
        type: "ANALYSIS_RESULT",
        payload: payload as never,
      };
      self.postMessage(res);
      return;
    }

    if (req.type === "SIMULATE_REMEDIATION") {
      const payload = await runFixedApi(
        req.id,
        "simulate_remediation_bytes",
        req.rawBytes,
        req.selectedControlIds,
        req.config
      );
      const res: WorkerResponse = {
        id: req.id,
        type: "ANALYSIS_RESULT",
        payload: payload as never,
      };
      self.postMessage(res);
    }
  } catch (err) {
    const typedErr = err as Error & { code?: string };
    const res: WorkerResponse = {
      id: req.id,
      type: "ERROR",
      errorCode: typedErr.code ?? "WORKER_EXECUTION_ERROR",
      message: typedErr.message || "Unexpected worker execution failure.",
    };
    self.postMessage(res);
  }
};
