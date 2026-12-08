# BlastGraph Architecture

## Core Contract

All interfaces (CLI, Pyodide Worker, and BlastGraph Cloud Lambda) invoke the exact same in-memory entrypoint:

- `blastgraph.api.preflight_plan_bytes(raw_bytes, config)`
- `blastgraph.api.analyze_plan_bytes(raw_bytes, config)`
- `blastgraph.api.simulate_remediation_bytes(raw_bytes, selected_control_ids, config)`

No temporary files are created during analysis.

## Pipeline Layers

1. **Compiler (`blastgraph/compiler/`)**: Iterative depth check, duplicate-key rejection via `object_pairs_hook`, schema validation (`format_version` `1.0`–`1.2`), sensitive redaction, `after_unknown` preservation, and RFC 6901 JSON Pointer extraction.
2. **Domain Evaluators (`blastgraph/iam/`, `blastgraph/vpc/`)**: Independent deterministic evaluation of IAM policies/boundaries/SCPs and VPC routes/NACLs/Security Groups.
3. **Graph & Simulation (`blastgraph/graph/`, `blastgraph/remediation/`)**: Cycle-safe bounded simple path enumeration (`max_nodes`, `max_edges`, `max_hops`, `max_paths`) and branch-and-bound + greedy weighted hitting-set solver with full graph re-simulation.
4. **Detection & Evidence (`blastgraph/detection/`, `blastgraph/evidence/`)**: Telemetry coverage matrix (`NOT_EVALUATED` when omitted) and RFC 8785 JCS deterministic `report.json`, `manifest.json`, and `report-summary.json`.
5. **Browser Workbench (`web/`)**: Vite static bundle serving local Pyodide runtime, pinned `blastgraph_core` wheel, and synthetic demo plans with zero external CDN dependencies.
