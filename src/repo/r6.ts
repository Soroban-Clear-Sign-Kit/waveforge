import { promises as fs } from "node:fs";
import path from "node:path";
import yaml from "yaml";
import type { CheckResult } from "../report.js";
import { dirExists, findGoModFiles, readTextFile } from "../util/fs.js";

function triggersOnPullRequest(onValue: unknown): boolean {
  if (typeof onValue === "string") {
    return onValue.toLowerCase() === "pull_request";
  }
  if (Array.isArray(onValue)) {
    return onValue.some((item) => typeof item === "string" && item.toLowerCase() === "pull_request");
  }
  if (onValue && typeof onValue === "object") {
    return Object.keys(onValue).some((key) => key.toLowerCase() === "pull_request");
  }
  return false;
}

interface WorkflowStep {
  run?: unknown;
  uses?: unknown;
  name?: unknown;
}

interface WorkflowJob {
  steps?: unknown;
}

interface WorkflowInspection {
  hasTestStep: boolean;
  hasGoTestStep: boolean;
  hasGoLintStep: boolean;
}

function inspectWorkflowJobs(jobs: unknown): WorkflowInspection {
  const inspection: WorkflowInspection = {
    hasTestStep: false,
    hasGoTestStep: false,
    hasGoLintStep: false,
  };
  if (!jobs || typeof jobs !== "object") {
    return inspection;
  }
  for (const job of Object.values(jobs as Record<string, WorkflowJob>)) {
    if (job && Array.isArray(job.steps)) {
      for (const step of job.steps as WorkflowStep[]) {
        if (!step || typeof step !== "object") continue;
        if (typeof step.run === "string") {
          if (/\btest\b/i.test(step.run)) {
            inspection.hasTestStep = true;
          }
          if (/\bgo\s+test\b/i.test(step.run)) {
            inspection.hasGoTestStep = true;
          }
          if (/\b(golangci-lint|staticcheck)\b/i.test(step.run)) {
            inspection.hasGoLintStep = true;
          }
        }
        if (typeof step.uses === "string") {
          if (/golangci\/golangci-lint-action/i.test(step.uses)) {
            inspection.hasGoLintStep = true;
          }
        }
      }
    }
  }
  return inspection;
}

export interface R6CheckOptions {
  projectTypes?: string[];
}

export async function r6Check(root: string, options?: R6CheckOptions): Promise<CheckResult> {
  const workflowsDir = path.join(root, ".github", "workflows");

  const goModFiles = await findGoModFiles(root);
  const isGoRepo = goModFiles.length > 0 || Boolean(options?.projectTypes?.includes("go"));
  const goEvidence = goModFiles.map((f) => `Detected Go module: ${path.relative(root, f).replace(/\\/g, "/")}`);

  if (!(await dirExists(workflowsDir))) {
    return {
      id: "R6",
      title: "CI Workflow Automation",
      status: "fail",
      message: "No .github/workflows directory found.",
      evidence: goEvidence.length > 0 ? goEvidence : undefined,
      fix: isGoRepo
        ? "Add a GitHub Actions workflow in .github/workflows/ triggering on pull_request with 'go test ./...' and a Go linter (golangci-lint or staticcheck)."
        : "Add a GitHub Actions workflow in .github/workflows/ triggering on pull_request with a test step.",
    };
  }

  let entries: string[] = [];
  try {
    entries = await fs.readdir(workflowsDir);
  } catch {
    return {
      id: "R6",
      title: "CI Workflow Automation",
      status: "fail",
      message: "Could not read .github/workflows directory.",
      fix: "Ensure .github/workflows is readable.",
    };
  }

  const workflowFiles = entries.filter((e) => /\.(ya?ml)$/i.test(e));
  let matchingWorkflow: string | null = null;
  let goTestWorkflow: string | null = null;
  let goLintWorkflow: string | null = null;

  for (const file of workflowFiles) {
    const fullPath = path.join(workflowsDir, file);
    const content = await readTextFile(fullPath);
    if (!content) continue;

    try {
      const parsed = yaml.parse(content) as Record<string, unknown> | null;
      if (!parsed || typeof parsed !== "object") continue;

      const onClause = parsed["on"] ?? (parsed as Record<string, unknown>)["true"];
      if (!triggersOnPullRequest(onClause)) continue;

      const inspected = inspectWorkflowJobs(parsed["jobs"]);
      if (inspected.hasTestStep && !matchingWorkflow) {
        matchingWorkflow = file;
      }
      if (inspected.hasGoTestStep && !goTestWorkflow) {
        goTestWorkflow = file;
      }
      if (inspected.hasGoLintStep && !goLintWorkflow) {
        goLintWorkflow = file;
      }
    } catch {
      // ignore syntax error in one workflow
    }
  }

  if (isGoRepo) {
    if (!goTestWorkflow) {
      return {
        id: "R6",
        title: "CI Workflow Automation",
        status: "fail",
        message: "Go module detected (go.mod), but no pull_request workflow in .github/workflows/ runs 'go test'.",
        evidence: [...goEvidence, "Missing 'go test' step in pull_request CI workflows"],
        fix: "Add a pull_request CI workflow step running 'go test ./...' and a Go linter such as golangci-lint or staticcheck.",
      };
    }

    if (!goLintWorkflow) {
      return {
        id: "R6",
        title: "CI Workflow Automation",
        status: "warn",
        message: `Found Go CI workflow (${goTestWorkflow}) running 'go test', but no Go linting step (golangci-lint or staticcheck) was detected.`,
        evidence: [...goEvidence, `Go tests found in ${goTestWorkflow}`, "Missing golangci-lint or staticcheck step"],
        fix: "Add a Go linting step (golangci-lint or staticcheck) to your pull_request CI workflow in .github/workflows/.",
      };
    }

    return {
      id: "R6",
      title: "CI Workflow Automation",
      status: "pass",
      message: `Found Go CI workflow (${goTestWorkflow}) triggered on pull_request with 'go test' and Go linting (${goLintWorkflow}).`,
      evidence: [...goEvidence, `Go tests: ${goTestWorkflow}`, `Go lint: ${goLintWorkflow}`],
    };
  }

  if (!matchingWorkflow) {
    return {
      id: "R6",
      title: "CI Workflow Automation",
      status: "fail",
      message: "No workflow in .github/workflows/ triggers on pull_request with a test step.",
      fix: "Add a workflow in .github/workflows/ that triggers on pull_request with a run step containing 'test'.",
    };
  }

  return {
    id: "R6",
    title: "CI Workflow Automation",
    status: "pass",
    message: `Found CI workflow (${matchingWorkflow}) triggered on pull_request with automated test step.`,
  };
}

r6Check.id = "R6";
r6Check.title = "CI Workflow Automation";
r6Check.run = (root = ".", options?: R6CheckOptions) => r6Check(root, options);

export { r6Check as checkR6 };
