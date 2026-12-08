import path from "node:path";
import type { CheckResult, Report } from "../report.js";
import { score, summarizeResults } from "../report.js";
import { fileExists, findFiles, hasGoMod, readTextFile } from "../util/fs.js";
import { r1Check } from "./r1.js";
import { r2Check } from "./r2.js";
import { r3Check } from "./r3.js";
import { r4Check } from "./r4.js";
import { r5Check } from "./r5.js";
import { r6Check } from "./r6.js";
import { r7Check } from "./r7.js";
import { r8Check } from "./r8.js";
import { r9Check } from "./r9.js";
import { r10Check } from "./r10.js";
import { r11Check } from "./r11.js";
import { r12Check } from "./r12.js";
import { r13Check } from "./r13.js";

export type RepoCheck =
  | (((root: string, options?: CheckOptions) => Promise<CheckResult>) & {
      id: string;
      title?: string;
      run?: (root?: string, options?: CheckOptions) => Promise<CheckResult>;
    })
  | {
      id: string;
      title: string;
      run: (root?: string, options?: CheckOptions) => Promise<CheckResult>;
    };

export const repoChecks: RepoCheck[] = [
  r1Check,
  r2Check,
  r3Check,
  r4Check,
  r5Check,
  r6Check,
  r7Check,
  r8Check,
  r9Check,
  r10Check,
  r11Check,
  r12Check,
  r13Check,
];

export type ProjectType = "node" | "rust" | "go";

export async function detectProjectTypes(repoPath: string): Promise<ProjectType[]> {
  const types: ProjectType[] = [];
  if (await fileExists(path.join(repoPath, "package.json"))) {
    types.push("node");
  }
  const cargoFiles = await findFiles(
    repoPath,
    /^Cargo\.toml$/,
    new Set(["target", "node_modules", ".git", "dist", "fixtures", "examples"]),
  );
  if (cargoFiles.length > 0) {
    types.push("rust");
  }
  if (await hasGoMod(repoPath)) {
    types.push("go");
  }
  return types;
}

export interface CheckOptions {
  offline?: boolean;
  projectTypes?: ProjectType[];
  network?: string;
  rpcUrl?: string;
  rpc?: import("./r8.js").RpcClientLike;
  sorobanCratesFound?: boolean;
  minTtlLedgers?: number;
  verifyWasmCode?: boolean;
}

export type RepoOptions = CheckOptions;

interface WaveforgeRcConfig {
  skip?: string[];
  minTtlLedgers?: number;
}

async function loadWaveforgeRc(repoPath: string): Promise<WaveforgeRcConfig | null> {
  const rcPath = path.join(repoPath, ".waveforgerc.json");
  if (!(await fileExists(rcPath))) return null;
  const content = await readTextFile(rcPath);
  if (!content) return null;
  try {
    const parsed = JSON.parse(content) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const cfg: WaveforgeRcConfig = {};
    if (Array.isArray(parsed["skip"])) {
      cfg.skip = parsed["skip"].filter((v): v is string => typeof v === "string");
    }
    if (
      typeof parsed["minTtlLedgers"] === "number" &&
      Number.isInteger(parsed["minTtlLedgers"]) &&
      parsed["minTtlLedgers"] >= 0
    ) {
      cfg.minTtlLedgers = parsed["minTtlLedgers"];
    }
    return cfg;
  } catch {
    return null;
  }
}

export async function runRepoChecks(repoPath: string, options: CheckOptions = {}): Promise<Report> {
  const results: CheckResult[] = [];
  const rc = await loadWaveforgeRc(repoPath);
  const projectTypes = options.projectTypes ?? (await detectProjectTypes(repoPath));
  const currentOptions: CheckOptions = {
    ...options,
    projectTypes,
    minTtlLedgers: options.minTtlLedgers ?? rc?.minTtlLedgers,
  };

  // Never allow skipping R10 (secret key safety)
  const skipSet = new Set(
    (rc?.skip ?? [])
      .map((id) => id.trim().toUpperCase())
      .filter((id) => id.length > 0 && id !== "R10"),
  );

  for (const check of repoChecks) {
    if (skipSet.has(check.id.toUpperCase())) {
      results.push({
        id: check.id,
        title: check.title ?? check.id,
        status: "skipped",
        message: "Skipped via .waveforgerc.json.",
      });
      continue;
    }

    const result: CheckResult =
      typeof check === "function" ? await check(repoPath, currentOptions) : await check.run(repoPath, currentOptions);
    results.push(result);

    if (result.id === "R7" && currentOptions.sorobanCratesFound === undefined) {
      currentOptions.sorobanCratesFound = result.status !== "skipped";
    }
  }

  return {
    kind: "repo",
    target: repoPath,
    score: score(results),
    results,
    summary: summarizeResults(results),
    generatedAt: new Date().toISOString(),
  };
}

export {
  r1Check,
  r2Check,
  r3Check,
  r4Check,
  r5Check,
  r6Check,
  r7Check,
  r8Check,
  r9Check,
  r10Check,
  r11Check,
  r12Check,
  r13Check,
};
