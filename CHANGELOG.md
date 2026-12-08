# Changelog — BlastGraph

## [1.0.0] - 2026-12-08
### Added
- Initial release of `blastgraph-core` (`1.0.0`) zero-dependency Python 3.12+ package (`py3-none-any.whl`).
- Implemented Engines 1–7: Terraform Plan Compiler & Redactor, IAM Governance Evaluator, VPC Reachability Evaluator, Bounded Attack Graph Compiler, Exact + Greedy Weighted Hitting-Set Remediation Solver, Synthetic Detection Coverage Validator, and RFC 8785 Canonical Evidence/Manifest Generator.
- Unified in-memory public API (`preflight_plan_bytes`, `analyze_plan_bytes`, `simulate_remediation_bytes`) and offline CLI (`blastgraph.cli`).
- Curated synthetic fixtures (`scenario_1_bastion_to_rds.json`, `scenario_2_wildcard_iam_s3.json`, `scenario_3_hardened_baseline.json`).
- Offline-first React 19 + Vite + TypeScript + `@xyflow/react` + `elkjs` + Pyodide Web Worker security workbench (`web/`).
