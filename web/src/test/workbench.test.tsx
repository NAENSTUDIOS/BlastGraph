import { describe, expect, it, beforeEach } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { App } from "../App";
import { useBlastGraphStore } from "../app/store";
import { StagePipelinePanel } from "../shared/components/StagePipelinePanel";
import { buildStandaloneHtmlReport } from "../shared/utils/htmlReportExport";
import { computeBlastRadiusCone, computeChokePoints } from "../shared/utils/graphIntelligence";
import { encodeCanonicalJcs, verifyCloudReportImport } from "../shared/utils/reportVerification";
import { inspectUploadedPdf } from "../shared/utils/pdfPlanExtractor";
import type { ReportDocument } from "../shared/types/reportSchema";

function makeSampleReport(title = "Confirmed attack path"): ReportDocument {
  return {
    schema_version: "1.0.0",
    core_version: "1.0.0",
    metadata: {
      mode: "OFFLINE",
      terraform_format_version: "1.2",
      terraform_version: "1.9.5",
      input_sha256: "a".repeat(64),
      non_exhaustive_redaction_notice: "Non-exhaustive notice",
    },
    engine_statuses: {
      compiler: {
        engine: "Engine 1: Terraform Plan Compiler",
        status: "EVALUATED",
        reason: "Parsed 2 resource changes.",
        evaluated_items_count: 2,
      },
      iam: {
        engine: "Engine 2: IAM Governance",
        status: "NOT_APPLICABLE",
        reason: "Plan contains zero IAM principals.",
        evaluated_items_count: 0,
      },
      detection: {
        engine: "Engine 6: Detection Coverage",
        status: "NOT_EVALUATED",
        reason: "Telemetry fixture omitted.",
        evaluated_items_count: 0,
      },
    },
    resource_summary: {
      total_resource_changes: 2,
      assets_count: 2,
      identities_count: 0,
      network_nodes_count: 1,
      redacted_count: 1,
      unknown_count: 0,
      redacted_paths: ["/resource_changes/0/change/after/password"],
      unknown_paths: [],
    },
    iam_governance: {
      supported_semantic_subset: {},
      non_human_identities: [],
    },
    graph: {
      nodes: [
        {
          id: "internet:public",
          label: "Public Internet",
          node_type: "internet",
          resource_address: "internet:public",
          resource_type: "external_internet",
          vpc_id: null,
          subnet_id: null,
          is_critical: false,
          is_entry: true,
          sensitive: false,
          unknown: false,
        },
        {
          id: "asset:aws_db_instance.core",
          label: "aws_db_instance.core",
          node_type: "database",
          resource_address: "aws_db_instance.core",
          resource_type: "aws_db_instance",
          vpc_id: null,
          subnet_id: null,
          is_critical: true,
          is_entry: false,
          sensitive: true,
          unknown: false,
        },
      ],
      edges: [
        {
          id: "edge:internet->db",
          source_id: "internet:public",
          target_id: "asset:aws_db_instance.core",
          relation_type: "NETWORK_REACHABLE",
          decision: "REACHABLE",
          classification: "CONFIRMED_IN_MODEL",
          confidence: "HIGH",
          provenance: {
            resource_address: "aws_db_instance.core",
            json_pointer: "/resource_changes/0/change/after",
            source_fixture: "terraform_plan",
          },
          evidence_summary: "Direct reachability on tcp/5432",
          rule_trace: ["sg_ingress_allow:0"],
          assumptions: [],
          protocol: "tcp",
          port: 5432,
          action: null,
          sensitive: false,
          unknown: false,
        },
      ],
      blocked_edges: [],
      containers: [],
      paths: [
        {
          path_id: "PATH-001",
          node_ids: ["internet:public", "asset:aws_db_instance.core"],
          edge_ids: ["edge:internet->db"],
          classification: "CONFIRMED_IN_MODEL",
          confidence: "HIGH",
          entry_node_id: "internet:public",
          target_node_id: "asset:aws_db_instance.core",
          summary: "internet:public -> asset:aws_db_instance.core",
          assumptions: [],
        },
      ],
      confirmed_path_count: 1,
      potential_path_count: 0,
      indeterminate_path_count: 0,
      critical_asset_ids: ["asset:aws_db_instance.core"],
    },
    findings: [
      {
        finding_id: "FND-PATH-001",
        engine: "graph",
        rule_id: "BG-PATH-CONFIRMED-001",
        title,
        severity: "CRITICAL",
        confidence: "MEDIUM",
        classification: "CONFIRMED_IN_MODEL",
        explanation: "Deterministic path verified.",
        recommendation: "Restrict SG ingress.",
        evidence: {},
        provenance: {
          resource_address: "aws_db_instance.core",
          json_pointer: "/resource_changes/0/change/after",
          source_fixture: "terraform_plan",
        },
        affected_addresses: ["aws_db_instance.core"],
        sensitive: false,
        unknown: false,
      },
    ],
    remediation: {
      status: "OPTIMAL",
      status_reason: "Exact solver succeeded.",
      optimization_scope: "CONFIRMED_AND_POTENTIAL_PATHS",
      total_cost: 2,
      selected_control_ids: ["REM-SG-0"],
      candidates: [
        {
          control_id: "REM-SG-0",
          title: "Restrict SG ingress",
          control_type: "SECURITY_GROUP_RESTRICT",
          target_resource: "aws_security_group.db",
          cost_weight: 2,
          covered_path_ids: ["PATH-001"],
          target_edge_ids: ["edge:internet->db"],
          simulated_patch: { action: "restrict" },
          rationale: "Blocks public ingress.",
          json_pointer: "/resource_changes/0/change/after",
        },
      ],
      targeted_paths_before: ["PATH-001"],
      broken_path_ids: ["PATH-001"],
      residual_path_ids: [],
      residual_targeted_paths: [],
      residual_indeterminate_paths: [],
      re_simulation_verified: true,
      limitations: ["SIMULATION ONLY"],
      simulated_graph: {
        edges: [],
        simulated_blocked_edges: [
          {
            id: "edge:internet->db",
            source_id: "internet:public",
            target_id: "asset:aws_db_instance.core",
            relation_type: "NETWORK_REACHABLE",
            original_decision: "REACHABLE",
            simulated_decision: "SIMULATED_BLOCKED",
            decision: "SIMULATED_BLOCKED",
            classification: "CONFIRMED_IN_MODEL",
            confidence: "HIGH",
            applied_control_id: "REM-SG-0",
            applied_control_ids: ["REM-SG-0"],
            provenance: {
              resource_address: "aws_db_instance.core",
              json_pointer: "/resource_changes/0/change/after",
              source_fixture: "terraform_plan",
            },
            supporting_evidence: { simulated_block_evidence: "Blocked via SG restrict." },
            protocol: "tcp",
            port: 5432,
            action: null,
          },
        ],
        paths: [],
      },
    },
    detection_matrix: {
      evaluated: false,
      rows: [
        {
          edge_id: "edge:internet->db",
          relation_type: "NETWORK_REACHABLE",
          action_or_protocol: "tcp/5432",
          management_event_status: "NOT_EVALUATED",
          data_event_status: "NOT_EVALUATED",
          required_fields_status: "NOT_EVALUATED",
          rule_status: "NOT_EVALUATED",
          overall_status: "NOT_EVALUATED",
          matched_rules: [],
          notes: "Omitted fixture",
        },
      ],
    },
    diagnostics: [],
  };
}

describe("BlastGraph Security Workbench", () => {
  beforeEach(() => {
    useBlastGraphStore.setState({
      activeView: "intake",
      bundle: null,
      simulatedBundle: null,
      rawPlanBytes: null,
      telemetryName: null,
      telemetryFixture: null,
      pipelineStages: [],
      toasts: [],
      recentRuns: [],
      importedHashStatus: "NONE",
      importedStatusNote: null,
    });
  });

  it("renders Intake & Demo Hub with offline trust badge and 3 demo cards", () => {
    render(<App />);
    expect(screen.getByText(/100% OFFLINE WASM ENGINE/i)).toBeInTheDocument();
    expect(screen.getByText(/Scenario 1: Public Bastion/i)).toBeInTheDocument();
    expect(screen.getByText(/Scenario 2: Wildcard Lambda Role/i)).toBeInTheDocument();
    expect(screen.getByText(/Scenario 3: Hardened Least-Privilege/i)).toBeInTheDocument();
  });

  it("verifies Cloud report SHA-256 against manifest and detects tampering", async () => {
    const encoder = new TextEncoder();
    const reportBytes = encoder.encode(JSON.stringify(makeSampleReport()));
    const digestBuf = await crypto.subtle.digest("SHA-256", reportBytes);
    const hash = Array.from(new Uint8Array(digestBuf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    const manifestBytes = encoder.encode(
      JSON.stringify({
        schema_version: "1.0.0",
        core_version: "1.0.0",
        report_schema_version: "1.0.0",
        input_sha256: "a".repeat(64),
        report_sha256: hash,
        canonicalization: "RFC8785-JCS",
        timestamp: "2026-12-08T00:00:00Z",
        checksum_scope: "Bytes match only.",
      })
    );

    const ok = await verifyCloudReportImport(reportBytes, manifestBytes);
    expect(ok.hashStatus).toBe("VERIFIED");

    const tamperedBytes = encoder.encode(JSON.stringify(makeSampleReport("Tampered")));
    const bad = await verifyCloudReportImport(tamperedBytes, manifestBytes);
    expect(bad.hashStatus).toBe("HASH_MISMATCH");
  });

  it("escapes hostile HTML strings in findings table and separates Severity vs Confidence", async () => {
    const encoder = new TextEncoder();
    const hostileTitle = "<img src=x onerror=alert(1)> Hostile Finding";
    const reportBytes = encoder.encode(JSON.stringify(makeSampleReport(hostileTitle)));

    await act(async () => {
      await useBlastGraphStore.getState().importCloudReport(reportBytes, null);
      useBlastGraphStore.getState().setActiveView("findings");
    });

    const { container } = render(<App />);
    expect(container.querySelector("img")).toBeNull();
    const table = screen.getByRole("table");
    expect(within(table).getByText(hostileTitle)).toBeInTheDocument();
    expect(within(table).getByText("CRITICAL")).toBeInTheDocument();
    expect(within(table).getByText("MEDIUM")).toBeInTheDocument();
  });

  it("renders Remediation Simulator, separated Detection Matrix, and Manifest timings cleanly", async () => {
    const encoder = new TextEncoder();
    const reportBytes = encoder.encode(JSON.stringify(makeSampleReport()));
    const digestBuf = await crypto.subtle.digest("SHA-256", reportBytes);
    const hash = Array.from(new Uint8Array(digestBuf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    const manifestBytes = encoder.encode(
      JSON.stringify({
        schema_version: "1.0.0",
        core_version: "1.0.0",
        report_schema_version: "1.0.0",
        input_sha256: "a".repeat(64),
        report_sha256: hash,
        canonicalization: "RFC8785-JCS",
        hashed_payload_excludes: ["metadata.timings_ms"],
        timestamp: "2026-12-08T00:00:00Z",
        checksum_scope: "SHA-256 over RFC 8785 canonical report JSON bytes.",
        runtime_diagnostics: {
          engine_timings_ms: {
            compiler_ms: 1.25,
            iam_ms: 0.75,
            vpc_ms: 0.5,
            graph_ms: 0.4,
            remediation_ms: 0.3,
            detection_ms: 0.2,
            evidence_ms: 0.6,
            total_ms: 4.0,
          },
          hashed: false,
        },
      })
    );

    await act(async () => {
      await useBlastGraphStore.getState().importCloudReport(reportBytes, manifestBytes);
      useBlastGraphStore.getState().setActiveView("remediation");
    });

    const { container, rerender } = render(<App />);
    expect(screen.getByText(/SOLVER: OPTIMAL/i)).toBeInTheDocument();
    expect(screen.getByText(/SCOPE: CONFIRMED_AND_POTENTIAL_PATHS/i)).toBeInTheDocument();
    expect(screen.getByText(/Targeted Before/i)).toBeInTheDocument();
    expect(screen.getByText(/Residual Targeted/i)).toBeInTheDocument();
    expect(screen.getByText(/Residual Indet\./i)).toBeInTheDocument();
    expect(screen.getByText(/SIMULATION ONLY — NO INFRASTRUCTURE MODIFIED/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Simulated Fix/i })).toBeEnabled();
    const sidebar = container.querySelector("aside");
    expect(sidebar).not.toBeNull();
    const pathStrip = within(sidebar!).getByText("Indet.").parentElement?.parentElement;
    expect(pathStrip).toBeTruthy();
    expect(within(pathStrip!).getByText("Confirmed")).toBeInTheDocument();
    expect(within(pathStrip!).getByText("Potential")).toBeInTheDocument();
    expect(within(pathStrip!).getByText("Indet.")).toBeInTheDocument();

    await act(async () => {
      useBlastGraphStore.getState().setActiveView("detection");
    });
    rerender(<App />);
    expect(screen.getByText(/NOT_EVALUATED \(NO FIXTURE\)/i)).toBeInTheDocument();
    expect(screen.queryByText(/Cryptographic Provenance Manifest/i)).toBeNull();

    await act(async () => {
      useBlastGraphStore.getState().setActiveView("manifest");
    });
    rerender(<App />);
    expect(screen.getByText(/Cryptographic Provenance Manifest/i)).toBeInTheDocument();
    expect(screen.getByText(/Engine Execution Applicability & Status/i)).toBeInTheDocument();
    expect(screen.getByText(/NOT_APPLICABLE/i)).toBeInTheDocument();
    expect(screen.getByText(/Measured Per-Engine Execution Timings/i)).toBeInTheDocument();
    expect(screen.getByText(/Engine 1: Terraform Compiler/i)).toBeInTheDocument();
    expect(screen.getByText("1.250 ms")).toBeInTheDocument();
  });

  it("verifies RFC 8785 deterministic digest even when report.json contains measured engine_timings_ms", async () => {
    const encoder = new TextEncoder();
    const base = makeSampleReport();
    const cleanCanon = encoder.encode(encodeCanonicalJcs(base));
    const digestBuf = await crypto.subtle.digest("SHA-256", cleanCanon);
    const deterministicHash = Array.from(new Uint8Array(digestBuf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    // Pretty-printed report.json with live per-engine timings added inside metadata
    const withTimings = {
      ...base,
      metadata: {
        ...base.metadata,
        engine_timings_ms: { compiler_ms: 2.345, evidence_ms: 0.912, total_ms: 3.257 },
      },
    };
    const reportBytes = encoder.encode(JSON.stringify(withTimings, null, 2));
    const manifestBytes = encoder.encode(
      JSON.stringify({
        schema_version: "1.0.0",
        core_version: "1.0.0",
        report_schema_version: "1.0.0",
        input_sha256: "a".repeat(64),
        report_sha256: deterministicHash,
        canonicalization: "RFC8785-JCS",
        hashed_payload_excludes: ["metadata.engine_timings_ms", "metadata.timings_ms"],
        timestamp: "2026-12-08T00:00:00Z",
        checksum_scope: "SHA-256 excluding wall-clock timing metadata.",
      })
    );

    const verified = await verifyCloudReportImport(reportBytes, manifestBytes);
    expect(verified.hashStatus).toBe("VERIFIED");
    expect(verified.bundle.timings_ms?.compiler_ms).toBe(2.345);
  });

  it("clears stale edge selection and switches EvidenceInspector when clicking a finding row in FindingsTableView", async () => {
    const encoder = new TextEncoder();
    const doc = makeSampleReport("Path Finding");
    doc.findings.push({
      finding_id: "FND-IMDS-002",
      engine: "iam",
      rule_id: "BG-EC2-IMDS-001",
      title: "EC2 instance allows IMDSv1 fallback",
      severity: "MEDIUM",
      confidence: "HIGH",
      classification: "CONFIRMED_IN_MODEL",
      explanation: "metadata_options.http_tokens is set to optional rather than required.",
      recommendation: "Set metadata_options.http_tokens = 'required' on aws_instance.bastion.",
      evidence: {},
      provenance: {
        resource_address: "aws_instance.bastion",
        json_pointer: "/resource_changes/1/change/after/metadata_options",
        source_fixture: "terraform_plan",
      },
      affected_addresses: ["aws_instance.bastion"],
      sensitive: false,
      unknown: false,
    });
    const reportBytes = encoder.encode(JSON.stringify(doc));

    await act(async () => {
      await useBlastGraphStore.getState().importCloudReport(reportBytes, null);
      useBlastGraphStore.getState().selectEdge("edge:internet->db");
      useBlastGraphStore.getState().setActiveView("findings");
    });

    const { rerender } = render(<App />);
    const table = screen.getByRole("table");
    const secondFindingCell = within(table).getByText("EC2 instance allows IMDSv1 fallback");
    fireEvent.click(secondFindingCell);
    rerender(<App />);

    expect(useBlastGraphStore.getState().selectedEdgeId).toBeNull();
    expect(useBlastGraphStore.getState().selectedFinding?.finding_id).toBe("FND-IMDS-002");
    expect(useBlastGraphStore.getState().activeView).toBe("workbench");

    const inspector = screen.getByLabelText("Evidence Inspector");
    expect(within(inspector).getByText("FND-IMDS-002")).toBeInTheDocument();
    expect(
      within(inspector).getByText(/metadata_options\.http_tokens is set to optional/i)
    ).toBeInTheDocument();
    expect(
      within(inspector).getByText(/Set metadata_options\.http_tokens = 'required'/i)
    ).toBeInTheDocument();

    await act(async () => {
      useBlastGraphStore.getState().setInspectorTab("evidence");
    });
    rerender(<App />);
    expect(within(inspector).getByText(/aws_instance\.bastion \(BG-EC2-IMDS-001\)/i)).toBeInTheDocument();
    expect(
      within(inspector).getByText("/resource_changes/1/change/after/metadata_options")
    ).toBeInTheDocument();
  });

  it("mounts EvidenceInspector in Remediation Simulator, shows operational impact, and toggles Accessible Table", async () => {
    const encoder = new TextEncoder();
    const doc = makeSampleReport("Path Finding");
    const reportBytes = encoder.encode(JSON.stringify(doc));

    await act(async () => {
      await useBlastGraphStore.getState().importCloudReport(reportBytes, null);
      useBlastGraphStore.getState().setActiveView("remediation");
      useBlastGraphStore.getState().setViewMode("simulated");
      useBlastGraphStore.getState().selectEdge("edge:internet->db");
      useBlastGraphStore.getState().setInspectorTab("why");
    });

    const { rerender } = render(<App />);
    // UI-05: Imported report read-only simulation explanation & operational impact present
    expect(screen.getByText(/Read-Only Imported Report/i)).toBeInTheDocument();
    expect(screen.getByText(/Operational Impact:/i)).toBeInTheDocument();

    // UI-01: EvidenceInspector mounted inside Remediation Simulator and updates on edge click
    const inspector = screen.getByLabelText("Evidence Inspector");
    expect(within(inspector).getByText("edge:internet->db")).toBeInTheDocument();
    expect(within(inspector).getByText(/Simulated Remediation Proof/i)).toBeInTheDocument();

    // Graph Accessible Table toggle displays modeled nodes & edges cleanly
    const tableTab = screen.getByRole("tab", { name: /Accessible Table/i });
    fireEvent.click(tableTab);
    rerender(<App />);
    expect(screen.getByText(/Modeled Graph Nodes/i)).toBeInTheDocument();
    expect(screen.getByText("aws_db_instance.core")).toBeInTheDocument();
  });

  it("renders authentic StagePipelinePanel disclosures, loads synthetic telemetry, and sanitizes HTML report exports", async () => {
    const encoder = new TextEncoder();
    const doc = makeSampleReport("<script>alert('xss')</script> Hostile Title");
    const verified = await verifyCloudReportImport(encoder.encode(JSON.stringify(doc)), null);
    const html = buildStandaloneHtmlReport(verified.bundle, "demo<plan>.json", "UNVERIFIED_NO_MANIFEST");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(&#39;xss&#39;)&lt;/script&gt;");
    expect(html).toContain("SIMULATION ONLY");

    await act(async () => {
      await useBlastGraphStore.getState().setTelemetryFixture("tel.json", {
        cloudtrail_trails: [{ name: "t", management_events: true }],
      });
    });
    expect(useBlastGraphStore.getState().telemetryName).toBe("tel.json");

    render(
      <StagePipelinePanel
        stages={[
          {
            stageId: "input_validation",
            order: 2,
            label: "Input Validation",
            status: "COMPLETED",
            startedAtIso: "2026-12-08T00:00:00Z",
            finishedAtIso: "2026-12-08T00:00:01Z",
            durationMs: 1.234,
            summary: "Validated Terraform format v1.2.",
            metrics: { size_bytes: 6721 },
          },
        ]}
      />
    );
    expect(screen.getByText("Input Validation")).toBeInTheDocument();
    expect(screen.getByText("1.234 ms")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Toggle details for Input Validation/i }));
    expect(screen.getByText(/size_bytes: 6721/i)).toBeInTheDocument();
  });

  it("computes Blast-Radius Cone, Choke Points, and opens Ctrl+K Command Palette", async () => {
    const doc = makeSampleReport("Choke test");
    const encoder = new TextEncoder();
    const verified = await verifyCloudReportImport(encoder.encode(JSON.stringify(doc)), null);
    useBlastGraphStore.setState({ bundle: verified.bundle, activeView: "workbench" });

    const cone = computeBlastRadiusCone("internet:public", verified.bundle.report.graph.edges);
    expect(cone.downstreamNodes.has("asset:aws_db_instance.core")).toBe(true);
    const choke = computeChokePoints(verified.bundle.report.graph.paths);
    expect(choke.maxEdgeCount).toBe(1);

    render(<App />);
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(screen.getByRole("dialog", { name: /Command palette search/i })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: /Command palette search/i })).not.toBeInTheDocument();
  });

  it("extracts embedded Terraform plan JSON and scans text-only PDFs offline cleanly", async () => {
    const tfJson = JSON.stringify({
      format_version: "1.2",
      terraform_version: "1.9.5",
      resource_changes: [
        { address: "aws_instance.bastion", type: "aws_instance", change: { actions: ["create"], after: {} } },
      ],
    });
    const escaped = tfJson.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
    const streamBody = `BT /F1 10 Tf (${escaped}) Tj ET`;
    const pdfPlanBytes = new TextEncoder().encode(
      `%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n2 0 obj << /Type /Page >> endobj\n3 0 obj << /Length ${streamBody.length} >>\nstream\n${streamBody}\nendstream\n%%EOF`,
    );

    const parsedPlan = await inspectUploadedPdf("plan_export.pdf", pdfPlanBytes);
    expect(parsedPlan.kind).toBe("terraform_plan_json");
    expect(parsedPlan.jsonText).toContain("aws_instance.bastion");
    expect(parsedPlan.jsonBytes).toBeTruthy();

    const textStream = "BT (Terraform plan: aws_instance.bastion 0.0.0.0/0 sts:AssumeRole) Tj ET";
    const pdfTextBytes = new TextEncoder().encode(
      `%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n2 0 obj << /Length ${textStream.length} >>\nstream\n${textStream}\nendstream\n%%EOF`,
    );
    const parsedText = await inspectUploadedPdf("notes.pdf", pdfTextBytes);
    expect(parsedText.kind).toBe("pdf_text_only");
    expect(parsedText.detectedResources).toContain("aws_instance.bastion");
    expect(parsedText.detectedCidrs).toContain("0.0.0.0/0");
    expect(parsedText.detectedIamSignals).toContain("sts:AssumeRole");

    render(<App />);
    const input = document.getElementById("plan-file-input") as HTMLInputElement;
    expect(input.accept).toContain(".pdf");
    const file = new File([pdfTextBytes], "notes.pdf", { type: "application/pdf" });
    Object.defineProperty(file, "arrayBuffer", { value: async () => pdfTextBytes.buffer });
    fireEvent.change(input, { target: { files: [file] } });
    expect(await screen.findByText(/PDF Inspected: notes\.pdf/i)).toBeInTheDocument();
  });
});
