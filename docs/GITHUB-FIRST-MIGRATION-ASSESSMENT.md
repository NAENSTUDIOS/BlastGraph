# BlastGraph Core — Stage 1 GitHub-First Architecture & Migration Assessment

**Date:** 2026-12-08 | **Status:** Stage 1 Verified

## 1. Current State Inspection (`.\BlastGraph`)

- **Frontend Stack:** React 19 + TypeScript + Vite 7 (`base: process.env.VITE_BASE_PATH || "./"`), Tailwind CSS v4, Zustand, `@xyflow/react`, `elkjs`, Radix UI, `lucide-react`.
- **Execution Engine:** Dedicated ES module Web Worker (`web/src/worker/pyodide.worker.ts`) loading bundled Pyodide v0.27.5 (`pyodide.mjs`, `pyodide.asm.js`, `pyodide.asm.wasm`, `python_stdlib.zip`, `pyodide-lock.json`) and bundled `blastgraph_core-1.0.0-py3-none-any.whl` via `fetch()` relative to `baseUrl`.
- **PWA & Service Worker:** `web/public/manifest.webmanifest`, SVG icons, and `web/public/sw.js` precaching 15 shell/WASM/wheel/fixture assets.
- **Gap Identified for Full GitHub Pages Subpath & Bundle Readiness:**
  1. `vite.config.ts` currently emits a single monolithic `2,064 kB` JS bundle without route-level lazy loading or `manualChunks`, and `sw.js` relies only on dynamic runtime fetch caching for newly hashed Vite chunks rather than parsing/updating smoothly with user-facing update detection.
  2. `App.tsx` computes `baseUrl` using `window.location.href` which must cleanly strip query/hash/filename segments so both root (`/`) and GitHub Pages project subpaths (`/BlastGraph/`) resolve `./pyodide/` and `./wheels/` reliably even after deep refresh.

## 2. Browser Execution Feasibility

All BlastGraph Core capabilities (strict validation, redaction, IAM/VPC/Graph/Remediation/Detection/Evidence generation, SHA-256 manifest verification, SVG & standalone HTML export) run **100% natively in the browser** via Pyodide WASM + Web Worker with zero server process required.

## 3. Target Optimizations (Stage 2 & Stages 6–7)

- Add `manualChunks` (`react-vendor`, `graph-vendor`) + `React.lazy()` code-splitting for heavy visualization views (`AttackGraphCanvas`, `RemediationSimulatorView`, `FindingsTableView`, `ManifestView`).
- Normalize Worker `baseUrl` cleanly via `new URL("./", document.baseURI).toString()`.
- Add cache version management and Service Worker update toast/banner.
- Keep existing CLI (`blastgraph.cli`), Python package, and `Start-BlastGraph.ps1` / `Stop-BlastGraph.ps1` completely intact as verified local fallback.
