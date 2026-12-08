"""Unified in-memory public API consumed identically by CLI, Pyodide, and BlastGraph Cloud."""

from __future__ import annotations

import time
from typing import Any

from blastgraph.compiler.compiler import compile_parsed_plan, compile_plan_bytes
from blastgraph.compiler.parser import parse_and_validate_plan_bytes
from blastgraph.detection.coverage import evaluate_detection_coverage
from blastgraph.evidence.reporter import build_analysis_bundle, sha256_hex
from blastgraph.graph.builder import build_attack_graph
from blastgraph.iam.evaluator import analyze_iam_governance
from blastgraph.models import AnalysisConfig, AnalysisMode
from blastgraph.remediation.solver import solve_and_simulate_remediation
from blastgraph.vpc.reachability import build_vpc_topology


def _coerce_config(config: AnalysisConfig | dict[str, Any] | None) -> AnalysisConfig:
    if config is None:
        return AnalysisConfig()
    if isinstance(config, AnalysisConfig):
        return config
    if isinstance(config, dict):
        mode_val = config.get("mode", AnalysisMode.OFFLINE.value)
        mode = AnalysisMode(mode_val) if not isinstance(mode_val, AnalysisMode) else mode_val
        scp_raw = config.get("scp_policies", ())
        return AnalysisConfig(
            mode=mode,
            max_input_bytes=int(config.get("max_input_bytes", 5 * 1024 * 1024)),
            max_json_depth=int(config.get("max_json_depth", 64)),
            max_resource_changes=int(config.get("max_resource_changes", 2000)),
            max_graph_nodes=int(config.get("max_graph_nodes", 2000)),
            max_graph_edges=int(config.get("max_graph_edges", 10000)),
            max_paths=int(config.get("max_paths", 200)),
            max_hops=int(config.get("max_hops", 8)),
            exact_solver_max_controls=int(config.get("exact_solver_max_controls", 16)),
            exact_solver_max_paths=int(config.get("exact_solver_max_paths", 64)),
            exact_solver_max_steps=int(config.get("exact_solver_max_steps", 50000)),
            telemetry_fixture=config.get("telemetry_fixture"),
            scp_policies=tuple(scp_raw) if isinstance(scp_raw, (list, tuple)) else (),
        )
    raise TypeError("config must be AnalysisConfig, dict, or None.")


def preflight_plan_bytes(
    raw_bytes: bytes,
    config: AnalysisConfig | dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Validate, redact, and summarize sensitive/unknown fields before full graph analysis."""
    cfg = _coerce_config(config)
    parsed = parse_and_validate_plan_bytes(raw_bytes, config=cfg)
    compiled = compile_parsed_plan(parsed, config=cfg)
    return {
        "valid": True,
        "format_version": compiled.format_version,
        "terraform_version": compiled.terraform_version,
        "input_sha256": sha256_hex(bytes(raw_bytes)),
        "size_bytes": len(raw_bytes),
        "resource_changes_count": compiled.resource_changes_count,
        "assets_count": len(compiled.assets),
        "identities_count": len(compiled.identities),
        "network_nodes_count": len(compiled.network_nodes),
        "redacted_count": len(compiled.redacted_paths),
        "unknown_count": len(compiled.unknown_paths),
        "redacted_paths": list(compiled.redacted_paths),
        "unknown_paths": list(compiled.unknown_paths),
        "secret_detection_notice": (
            "Sensitive markers and common secret keys are redacted, but automated secret detection "
            "is non-exhaustive. Review plan contents before sharing or uploading."
        ),
    }


def _run_pipeline(
    raw_bytes: bytes,
    cfg: AnalysisConfig,
    selected_control_ids: list[str] | tuple[str, ...] | None = None,
) -> dict[str, Any]:
    # Measure each of the 7 engines via perf_counter_ns() outside deterministic report body
    t0 = time.perf_counter_ns()
    compiled = compile_plan_bytes(raw_bytes, config=cfg)
    compiler_ms = round((time.perf_counter_ns() - t0) / 1_000_000.0, 3)

    t1 = time.perf_counter_ns()
    iam_gov = analyze_iam_governance(compiled)
    iam_ms = round((time.perf_counter_ns() - t1) / 1_000_000.0, 3)

    t2 = time.perf_counter_ns()
    topo = build_vpc_topology(compiled)
    vpc_ms = round((time.perf_counter_ns() - t2) / 1_000_000.0, 3)

    t3 = time.perf_counter_ns()
    graph = build_attack_graph(compiled, config=cfg, topology=topo)
    graph_ms = round((time.perf_counter_ns() - t3) / 1_000_000.0, 3)

    t4 = time.perf_counter_ns()
    rem = solve_and_simulate_remediation(
        compiled,
        graph,
        config=cfg,
        selected_control_ids=selected_control_ids,
        topology=topo,
    )
    remediation_ms = round((time.perf_counter_ns() - t4) / 1_000_000.0, 3)

    t5 = time.perf_counter_ns()
    det = evaluate_detection_coverage(graph, config=cfg)
    detection_ms = round((time.perf_counter_ns() - t5) / 1_000_000.0, 3)

    bundle = build_analysis_bundle(
        raw_bytes=raw_bytes,
        compiled=compiled,
        iam_gov=iam_gov,
        graph=graph,
        remediation=rem,
        detection=det,
        config=cfg,
        timings_ms={
            "compiler_ms": compiler_ms,
            "iam_ms": iam_ms,
            "vpc_ms": vpc_ms,
            "graph_ms": graph_ms,
            "remediation_ms": remediation_ms,
            "detection_ms": detection_ms,
        },
    )
    bundle["timings_ms"] = bundle["runtime_diagnostics"]["engine_timings_ms"]
    return bundle


def analyze_plan_bytes(
    raw_bytes: bytes,
    config: AnalysisConfig | dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Run all 7 BlastGraph engines in memory and return deterministic report/manifest/summary."""
    cfg = _coerce_config(config)
    return _run_pipeline(raw_bytes, cfg, selected_control_ids=None)


def simulate_remediation_bytes(
    raw_bytes: bytes,
    selected_control_ids: list[str] | tuple[str, ...],
    config: AnalysisConfig | dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Simulate user-selected Engine 5 controls in SIMULATED mode and verify broken/residual paths."""
    base_cfg = _coerce_config(config)
    sim_cfg = AnalysisConfig(
        mode=AnalysisMode.SIMULATED,
        max_input_bytes=base_cfg.max_input_bytes,
        max_json_depth=base_cfg.max_json_depth,
        max_resource_changes=base_cfg.max_resource_changes,
        max_graph_nodes=base_cfg.max_graph_nodes,
        max_graph_edges=base_cfg.max_graph_edges,
        max_paths=base_cfg.max_paths,
        max_hops=base_cfg.max_hops,
        exact_solver_max_controls=base_cfg.exact_solver_max_controls,
        exact_solver_max_paths=base_cfg.exact_solver_max_paths,
        exact_solver_max_steps=base_cfg.exact_solver_max_steps,
        telemetry_fixture=base_cfg.telemetry_fixture,
        scp_policies=base_cfg.scp_policies,
    )
    return _run_pipeline(raw_bytes, sim_cfg, selected_control_ids=list(selected_control_ids))
