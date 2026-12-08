import type { AnalysisBundle, PreflightResult } from "../shared/types/reportSchema";

export type WorkerRequest =
  | {
      id: string;
      type: "INIT_ENGINE";
      baseUrl: string;
    }
  | {
      id: string;
      type: "PREFLIGHT_PLAN";
      rawBytes: Uint8Array;
      config?: Record<string, unknown>;
    }
  | {
      id: string;
      type: "ANALYZE_PLAN";
      rawBytes: Uint8Array;
      config?: Record<string, unknown>;
    }
  | {
      id: string;
      type: "SIMULATE_REMEDIATION";
      rawBytes: Uint8Array;
      selectedControlIds: string[];
      config?: Record<string, unknown>;
    };

export type WorkerResponse =
  | {
      id: string;
      type: "READY";
      coreVersion: string;
      pythonVersion: string;
    }
  | {
      id: string;
      type: "PREFLIGHT_RESULT";
      payload: PreflightResult;
    }
  | {
      id: string;
      type: "ANALYSIS_RESULT";
      payload: AnalysisBundle;
    }
  | {
      id: string;
      type: "ERROR";
      errorCode: string;
      message: string;
    };
