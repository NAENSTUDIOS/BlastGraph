# BlastGraph — Offline Terraform Attack-Graph & Remediation Workbench

**NAENSTUDIOS | Zero-Dependency Pure-Python Core + 100% Offline Pyodide Web Workbench**

BlastGraph analyzes saved Terraform plan JSON files (`format_version` `1.0`, `1.1`, `1.2`) **strictly offline** (`OFFLINE` and `SIMULATED` modes only). It compiles infrastructure, IAM, and VPC models into an Intermediate Representation (IR), traces deterministic multi-hop attack paths, solves bounded weighted hitting-set remediations, maps optional synthetic telemetry blind spots, and emits RFC 8785 canonical JSON evidence bundles with SHA-256 manifests.

---

## Strict Engineering Boundaries

- **Modes:** `OFFLINE` and `SIMULATED` only.
- **Zero Cloud / Network / Execution:** `src/blastgraph/` uses Python 3.12+ standard library only (`dependencies = []`) and is enforced by an AST import ban (`test_zero_cloud_boundary.py`) forbidding `boto3`, `botocore`, `awscli`, `requests`, `urllib`, `socket`, and `subprocess`.
- **Never executes Terraform**, never discovers live AWS resources, never asks for AWS credentials, and never modifies live infrastructure.
- **Honest security semantics:**
  - `after_unknown` Terraform attributes are preserved as explicit unknown markers (`INDETERMINATE`), never coerced to `false`, empty, or safe.
  - `INDETERMINATE` edges are never promoted into `CONFIRMED_IN_MODEL` paths.
  - `Severity` and `Confidence` are strictly decoupled.
  - Greedy remediation fallbacks are always labeled `APPROXIMATE` (never `OPTIMAL`).

---

## Architecture

```mermaid
flowchart LR
  I["Saved plan.json + optional synthetic telemetry"] --> V["Engine 1: Strict UTF-8 / Dup-Key / Depth Parser & Redactor"]
  V --> IR["Typed Versioned IR (ID + Provenance + Sensitive/Unknown)"]
  IR --> IAM["Engine 2: IAM Evaluator"]
  IR --> VPC["Engine 3: VPC Reachability"]
  IAM --> AG["Engine 4: Bounded Attack Graph"]
  VPC --> AG
  AG --> REM["Engine 5: Weighted Hitting-Set + Re-Sim"]
  AG --> DET["Engine 6: Synthetic Detection Matrix"]
  REM --> EV["Engine 7: RFC 8785 Evidence + SHA-256 Manifest"]
  DET --> EV
  EV <--> CLI["Offline CLI (blastgraph.cli)"]
  EV <--> WASM["Pyodide Web Worker (zero network after boot)"] <--> UI["React Flow + ELK Workbench"]
```

---

## Repository Layout

- `src/blastgraph/` — Pure-Python `blastgraph-core` (`api.py`, `models.py`, `cli.py`, `compiler/`, `iam/`, `vpc/`, `graph/`, `remediation/`, `detection/`, `evidence/`).
- `fixtures/` — Three synthetic Terraform plan scenarios (`scenario_1_bastion_to_rds.json`, `scenario_2_wildcard_iam_s3.json`, `scenario_3_hardened_baseline.json`).
- `tests/` — AST boundary check, unit tests across all 7 engines, RFC 8785 parity, and SHA-256 determinism tests.
- `web/` — Vite + React 19 + TypeScript + Tailwind v4 + Zustand + `@xyflow/react` + `elkjs` + Radix UI + bundled local Pyodide Web Worker UI (with stage-by-stage progress streaming, optional telemetry JSON upload, remediation edge/node simulator inspection, toast feedback, and XSS-sanitized standalone HTML report export).
- `docs/` — Architecture, engine semantics, [Service Coverage Matrix](docs/SERVICE_COVERAGE_MATRIX.md), [User Guide](docs/USER_GUIDE.md), [SBOM & Licenses](docs/SBOM-AND-LICENSES.md), threat model, and ADRs.

---

## Windows PowerShell Quick Start

> **Note for Windows hosts with Smart App Control / AppLocker:** Invoke the CLI via `.venv\Scripts\python.exe -m blastgraph.cli` rather than generated unsigned `.venv\Scripts\blastgraph.exe` wrappers if unsigned script wrappers are blocked by OS policy.

```powershell
cd .\BlastGraph

# 1. Run core test suite and AST boundary verification
.\.venv\Scripts\python.exe -m pytest -v .\tests

# 2. Build pure-Python wheel
.\.venv\Scripts\python.exe -m pip wheel --no-deps --no-build-isolation --wheel-dir dist .

# 3. Validate and analyze a local Terraform plan fixture offline
.\.venv\Scripts\python.exe -m blastgraph.cli validate .\fixtures\scenario_1_bastion_to_rds.json
.\.venv\Scripts\python.exe -m blastgraph.cli analyze .\fixtures\scenario_1_bastion_to_rds.json --out .\out_s1

# 4. Sync wheel/fixtures/Pyodide assets and build the browser workbench
.\scripts\sync_web_assets.ps1
cd .\web
npm run typecheck
npm test
npm run build
cd ..

# 5. One-click offline browser launch & safe shutdown (PWA + Pyodide WASM)
.\Start-BlastGraph.ps1
.\Stop-BlastGraph.ps1

# 6. Package clean offline Windows release bundle (.zip + .sha256)
.\scripts\package_offline.ps1
```

See [docs/OFFLINE-INSTALL.md](docs/OFFLINE-INSTALL.md) for clean air-gapped installation instructions and GitHub Pages PWA details.

---

## 60-Second Portfolio Demo Walkthrough

1. Open the browser workbench (`npm run dev` or static GitHub Pages build). Note the **`100% OFFLINE WASM ENGINE`** header badge—after page load, all computation runs inside the local Pyodide Web Worker.
2. Click **Scenario 1: Public Bastion → Private RDS** to run all 7 Python engines in-browser:
   - Inspect the nested **VPC → Subnet → Resource** ELK graph (`Public Internet -> aws_instance.bastion -> aws_db_instance.core_db` in crimson solid, plus the `after_unknown` `staging_probe` path in slate dotted `INDETERMINATE`).
   - Click the edge or finding and view **Why? / Evidence / Detection** in the right inspector: see the RFC 6901 JSON Pointer, redacted DB password pointer, explicit engine execution status (`EVALUATED` / `NOT_APPLICABLE` / `NOT_EVALUATED`), and detection coverage badge.
3. Switch to **Remediation Sim**: observe the `SOLVER: OPTIMAL` minimum-cost hitting-set fix, toggle candidate controls on/off, and watch the graph sever attack paths in emerald `[SIMULATED_BLOCKED]` while node positions remain frozen.
4. Click **Scenario 2** (multi-hop wildcard Lambda role escalation) and **Scenario 3** (hardened least-privilege baseline with `0` confirmed paths), or import a signed `report.json` + `manifest.json` from BlastGraph Cloud to verify its SHA-256 locally via WebCrypto.

---

## Known Limits

- Evaluates a documented subset of AWS IAM (`Effect`, `Action`/`NotAction`, `Resource`/`NotResource`, `Principal`/`NotPrincipal`, explicit `Deny` precedence, permission boundaries, SCPs, and static `Bool`/`StringEquals`/`StringLike`/`IpAddress` conditions); unsupported runtime conditions become `INDETERMINATE`.
- Automated secret redaction covers Terraform `*_sensitive` flags and common secret key/token patterns, which is **non-exhaustive**.
- Detection coverage (`Engine 6`) reports `NOT_EVALUATED` unless a synthetic telemetry fixture is explicitly supplied.
