import path from "node:path";
import type { CheckResult } from "../report.js";
import { findRustFiles, readTextFile } from "../util/fs.js";
import type { CheckOptions } from "./index.js";
import { r7Check } from "./r7.js";
import { isRustTestFile, stripRustCommentsAndStrings } from "./rust-scan.js";

const TTL_CALL_REGEX = /\b(?:extend_ttl(?:_instance)?|extend_instance_ttl)\s*\(/;

type StorageTier = "instance" | "persistent" | "temporary";

function detectStorageTier(line: string, prevLine: string): StorageTier | null {
  for (const text of [line, prevLine]) {
    if (/\binstance\s*\(\s*\)|extend_ttl_instance|extend_instance_ttl/.test(text)) {
      return "instance";
    }
    if (/\bpersistent\s*\(\s*\)/.test(text)) {
      return "persistent";
    }
    if (/\btemporary\s*\(\s*\)/.test(text)) {
      return "temporary";
    }
  }
  return null;
}

/**
 * R11: Checks whether Soroban smart contracts manage storage lifetimes
 * via `extend_ttl` / `extend_ttl_instance` / `extend_instance_ttl`
 * in non-test contract source code.
 */
export async function r11Check(root: string, options: CheckOptions = {}): Promise<CheckResult> {
  let sorobanFound = options.sorobanCratesFound;
  if (sorobanFound === undefined) {
    const r7Result = await r7Check(root);
    sorobanFound = r7Result.status !== "skipped";
  }

  if (!sorobanFound) {
    return {
      id: "R11",
      title: "Contract Storage TTL Extension",
      status: "skipped",
      message: "No Soroban crates found.",
      fix: "Add a Cargo.toml with soroban-sdk if this repository contains Soroban contracts.",
    };
  }

  const rustFiles = await findRustFiles(root);
  const evidence: string[] = [];
  const tiers = new Set<StorageTier>();

  for (const filePath of rustFiles) {
    const relPath = path.relative(root, filePath).replace(/\\/g, "/");
    if (isRustTestFile(relPath)) continue;

    const content = await readTextFile(filePath);
    if (!content) continue;

    const stripped = stripRustCommentsAndStrings(content);
    const rawLines = content.split(/\r?\n/);
    const strippedLines = stripped.split(/\r?\n/);

    for (let i = 0; i < strippedLines.length; i++) {
      const strippedTrimmed = strippedLines[i]!.trim();
      if (strippedTrimmed.startsWith("#[cfg(test)]")) {
        break;
      }
      if (TTL_CALL_REGEX.test(strippedTrimmed)) {
        const prev = i > 0 ? strippedLines[i - 1]! : "";
        const tier = detectStorageTier(strippedTrimmed, prev);
        if (tier) tiers.add(tier);
        const rawTrimmed = (rawLines[i] ?? strippedTrimmed).trim();
        evidence.push(`${relPath}:${i + 1}: ${rawTrimmed}`);
      }
    }
  }

  if (evidence.length > 0) {
    const tierList = Array.from(tiers).sort();
    const tierSuffix = tierList.length > 0 ? ` across ${tierList.join(", ")} storage` : "";
    return {
      id: "R11",
      title: "Contract Storage TTL Extension",
      status: "pass",
      message: `Detected Soroban storage TTL extension logic${tierSuffix} (${evidence.length} call site${evidence.length === 1 ? "" : "s"}).`,
      evidence: evidence.slice(0, 10),
    };
  }

  return {
    id: "R11",
    title: "Contract Storage TTL Extension",
    status: "warn",
    message: "No Soroban contract storage TTL extension calls (extend_ttl) found in non-test Rust sources.",
    fix: "Add env.storage().instance().extend_ttl(...) or persistent storage TTL extension to prevent contract archival.",
  };
}

r11Check.id = "R11";
r11Check.title = "Contract Storage TTL Extension";
