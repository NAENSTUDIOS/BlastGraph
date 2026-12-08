# Security Policy — BlastGraph (Offline Core & Workbench)

## Security Architecture Commitments

1. **Zero Network / Cloud Execution:** `blastgraph-core` executes purely in memory on raw `bytes`.
2. **Input Bounds:** Default ingestion caps are `5 MiB` payload size, `64` JSON nesting depth, and `2,000` `resource_changes`. Duplicate JSON object keys at any nesting depth are rejected.
3. **Non-Exhaustive Secret Redaction:** Attributes marked in Terraform `before_sensitive` / `after_sensitive`, high-risk key names (`password`, `secret`, `token`, `private_key`, `user_data`, etc.), and known credential signatures (`AKIA...`, PEM headers) are redacted before graph compilation or report serialization. Users must still manually review Terraform plans before sharing outputs.
4. **Browser Worker Clarification:** The Pyodide Web Worker prevents UI blocking and keeps execution offline; it is **not** a security sandbox against a malicious browser extension or host compromise.
5. **XSS Protection:** Imported BlastGraph Cloud reports are schema-checked, size-bounded (`10 MiB`), WebCrypto SHA-256 verified against `manifest.json`, and rendered strictly through React text nodes without unsafe HTML injection.

## Reporting Vulnerabilities

Never commit secrets or real AWS credentials. Report security issues privately to NAENSTUDIOS maintainers with minimal synthetic reproduction payloads.
