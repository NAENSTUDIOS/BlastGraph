# BlastGraph Core — Offline Installation & Air-Gapped Operations Guide

## 1. Zero-Internet Architecture

BlastGraph Core v1.0.0 ships with **zero external runtime dependencies** in Python (`dependencies = []`) and **zero runtime network fetches** in its browser workbench:

- Pure-Python engine (`blastgraph_core-1.0.0-py3-none-any.whl`) uses Python 3.12+ stdlib only (`rfc8785` optional; pure-Python fallback included).
- Pyodide WASM (`pyodide.asm.wasm`, `pyodide.mjs`, `python_stdlib.zip`, `pyodide-lock.json`) is bundled locally inside `web/dist/pyodide/`.
- All icons, styles, React/ELK bundles, and synthetic scenarios live locally inside `web/dist/`.
- Service Worker (`sw.js`) + `manifest.webmanifest` enable standalone offline PWA installation.

---

## 2. Clean Offline Installation (Windows PowerShell)

### Option A — From Release ZIP (`BlastGraph-Core-v1.0.0-offline-win.zip`)

1. Verify archive integrity:
   ```powershell
   Get-FileHash .\BlastGraph-Core-v1.0.0-offline-win.zip -Algorithm SHA256
   ```
2. Extract the archive and open PowerShell inside the extracted directory:
   ```powershell
   Expand-Archive .\BlastGraph-Core-v1.0.0-offline-win.zip -DestinationPath .\BlastGraph-Core-v1.0.0
   cd .\BlastGraph-Core-v1.0.0
   ```
3. *(Optional CLI setup in a clean Python 3.12+ virtual environment, 100% offline)*:
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\python.exe -m pip install --no-index --find-links .\wheelhouse blastgraph-core
   .\.venv\Scripts\python.exe -m blastgraph.cli analyze .\fixtures\scenario_1_bastion_to_rds.json --out .\out_s1
   ```
4. Launch the Offline Browser Workbench + PWA:
   ```powershell
   .\Start-BlastGraph.ps1
   ```
5. Stop cleanly when finished:
   ```powershell
   .\Stop-BlastGraph.ps1
   ```

### Option B — From Source Repository (Clean Air-Gapped Build Verification)

```powershell
cd .\BlastGraph
python -m venv .venv_clean
.\.venv_clean\Scripts\python.exe -m pip install --no-index --find-links .\dist blastgraph-core
.\.venv_clean\Scripts\python.exe -m blastgraph.cli validate .\fixtures\scenario_1_bastion_to_rds.json
.\.venv_clean\Scripts\python.exe -m blastgraph.cli analyze .\fixtures\scenario_1_bastion_to_rds.json --out .\clean_out
.\Start-BlastGraph.ps1
```

---

## 3. Troubleshooting Startup

- **Port Already In Use:** Re-run with `.\Start-BlastGraph.ps1 -Port 4273`.
- **Restart Existing Server:** Run `.\Start-BlastGraph.ps1 -ForceRestart`.
- **Windows Smart App Control:** Always invoke Python module forms (`.\.venv\Scripts\python.exe -m blastgraph.cli ...`) rather than `.venv\Scripts\blastgraph.exe`.
