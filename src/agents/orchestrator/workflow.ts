import crypto from "node:crypto";
import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import type { DetectedIssue } from "@/agents/testing/types";
import {
  runIssueAnalysisAgent,
  type IssueAnalysisOutput,
} from "@/agents/diagnosis/issue-analysis-agent";
import {
  runPriorityAgent,
  type PrioritizedIssue,
} from "@/agents/diagnosis/priority-agent";
import {
  runRootCauseDiagnosisAgent,
  type RootCauseOutput,
} from "@/agents/diagnosis/root-cause-agent";
import {
  runRepairAgent,
  type RepairPatchOutput,
} from "@/agents/repair/repair-agent";
import { type ValidationResult } from "@/agents/verification/validation-agent";
import {
  runReportAgent,
  type AuditReport,
} from "@/services/reporting/report-agent";

export interface AgentTraceEntry {
  traceId: string;
  agentName: string;
  status: "completed" | "failed" | "skipped";
  durationMs: number;
  errorMessage?: string;
}

export const BugHunterStateAnnotation = Annotation.Root({
  traceId: Annotation<string>({
    reducer: (_, next) => next,
    default: () => crypto.randomUUID(),
  }),
  pagesScanned: Annotation<number>({
    reducer: (_, next) => next,
    default: () => 0,
  }),
  rawIssues: Annotation<DetectedIssue[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  sourceFiles: Annotation<Array<{ filePath: string; content: string }>>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  useLlm: Annotation<boolean>({
    reducer: (_, next) => next,
    default: () => false,
  }),
  maxDiagnoses: Annotation<number>({
    reducer: (_, next) => next,
    default: () => 5,
  }),
  analysis: Annotation<IssueAnalysisOutput | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),
  verifiedIssues: Annotation<DetectedIssue[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  prioritized: Annotation<PrioritizedIssue[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  diagnoses: Annotation<RootCauseOutput[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  proposedPatches: Annotation<RepairPatchOutput[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  awaitingHumanApproval: Annotation<boolean>({
    reducer: (_, next) => next,
    default: () => false,
  }),
  validations: Annotation<ValidationResult[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  report: Annotation<AuditReport | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),
  executionTrace: Annotation<AgentTraceEntry[]>({
    reducer: (prev, next) => [...prev, ...next],
    default: () => [],
  }),
});

export type BugHunterGraphState = typeof BugHunterStateAnnotation.State;

async function analyzeNode(state: BugHunterGraphState) {
  const start = Date.now();
  const analysis = await runIssueAnalysisAgent(state.rawIssues, {
    useLlm: state.useLlm,
  });
  const verifiedSet = new Set(analysis.verifiedIssueIds);
  const verifiedIssues = state.rawIssues.filter((i) => verifiedSet.has(i.id));

  return {
    analysis,
    verifiedIssues,
    executionTrace: [
      {
        traceId: state.traceId,
        agentName: "IssueAnalysisAgent",
        status: "completed" as const,
        durationMs: Date.now() - start,
      },
    ],
  };
}

async function prioritizeNode(state: BugHunterGraphState) {
  const start = Date.now();
  const prioritized = runPriorityAgent(state.verifiedIssues);

  return {
    prioritized,
    executionTrace: [
      {
        traceId: state.traceId,
        agentName: "PriorityAgent",
        status: "completed" as const,
        durationMs: Date.now() - start,
      },
    ],
  };
}

async function diagnoseNode(state: BugHunterGraphState) {
  const start = Date.now();
  const topIds = new Set(
    state.prioritized.slice(0, state.maxDiagnoses).map((p) => p.issueId)
  );
  const targetIssues = state.verifiedIssues.filter((i) => topIds.has(i.id));

  const diagnoses: RootCauseOutput[] = [];
  for (const issue of targetIssues) {
    const d = await runRootCauseDiagnosisAgent(issue, state.sourceFiles, {
      useLlm: state.useLlm,
    });
    diagnoses.push(d);
  }

  return {
    diagnoses,
    executionTrace: [
      {
        traceId: state.traceId,
        agentName: "RootCauseDiagnosisAgent",
        status: "completed" as const,
        durationMs: Date.now() - start,
      },
    ],
  };
}

async function repairNode(state: BugHunterGraphState) {
  const start = Date.now();
  const proposedPatches: RepairPatchOutput[] = [];

  for (const diag of state.diagnoses) {
    const issue = state.verifiedIssues.find((i) => i.id === diag.issueId);
    if (!issue) continue;
    const patch = await runRepairAgent(issue, diag, state.sourceFiles, {
      useLlm: state.useLlm,
    });
    if (patch) proposedPatches.push(patch);
  }

  return {
    proposedPatches,
    awaitingHumanApproval: proposedPatches.length > 0,
    executionTrace: [
      {
        traceId: state.traceId,
        agentName: "RepairAgent",
        status: "completed" as const,
        durationMs: Date.now() - start,
      },
    ],
  };
}

async function reportNode(state: BugHunterGraphState) {
  const start = Date.now();
  const report = runReportAgent({
    pagesScanned: state.pagesScanned,
    issues: state.verifiedIssues,
    prioritized: state.prioritized,
    validations: state.validations,
  });

  return {
    report,
    executionTrace: [
      {
        traceId: state.traceId,
        agentName: "ReportAgent",
        status: "completed" as const,
        durationMs: Date.now() - start,
      },
    ],
  };
}

export function createBugHunterWorkflow() {
  const graph = new StateGraph(BugHunterStateAnnotation)
    .addNode("analyze", analyzeNode)
    .addNode("prioritize", prioritizeNode)
    .addNode("diagnose", diagnoseNode)
    .addNode("repair", repairNode)
    .addNode("generate_report", reportNode)
    .addEdge(START, "analyze")
    .addConditionalEdges("analyze", (state) =>
      state.verifiedIssues.length > 0 ? "prioritize" : "generate_report"
    )
    .addEdge("prioritize", "diagnose")
    .addConditionalEdges("diagnose", (state) =>
      state.sourceFiles.length > 0 ? "repair" : "generate_report"
    )
    .addEdge("repair", "generate_report")
    .addEdge("generate_report", END);

  return graph.compile();
}
