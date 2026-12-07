import path from "node:path";
import type { CheckResult } from "../report.js";
import { findRustFiles, readTextFile } from "../util/fs.js";
import type { CheckOptions } from "./index.js";
import { r7Check } from "./r7.js";
import { isRustTestFile, stripRustCommentsAndStrings } from "./rust-scan.js";

const PUB_FN_REGEX = /\bpub\s+(?:async\s+)?fn\s+([a-zA-Z0-9_]+)\s*(?:<[^>]*>)?\s*\(/;
const ANY_FN_REGEX = /\b(?:pub(?:\s*\([^)]*\))?\s+)?(?:async\s+)?fn\s+([a-zA-Z0-9_]+)\s*(?:<[^>]*>)?\s*\(/;
const CONTRACTIMPL_REGEX = /#\[\s*contractimpl\b[^\]]*\]/;
const STORAGE_ACCESS_REGEX = /\.storage\s*\(\s*\)/;
const MUTATION_CALL_REGEX = /\.(?:set|remove|update)\s*\(|update_current_contract_wasm\s*\(/;
const AUTH_CALL_REGEX = /\.require_auth(?:_for_args)?\s*\(/;
const CALL_IDENT_REGEX = /\b([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/g;

const MAX_HELPER_DEPTH = 3;

export interface MutatingFn {
  name: string;
  line: number;
  hasAuth: boolean;
}

function countBraces(line: string): { open: number; close: number } {
  let open = 0;
  let close = 0;
  for (const ch of line) {
    if (ch === "{") open++;
    else if (ch === "}") close++;
  }
  return { open, close };
}

function extractCalledFunctions(body: string, selfName: string): Set<string> {
  const called = new Set<string>();
  CALL_IDENT_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = CALL_IDENT_REGEX.exec(body)) !== null) {
    const ident = match[1]!;
    if (ident !== selfName) {
      called.add(ident);
    }
  }
  return called;
}

/**
 * Indexes all functions in a stripped Rust source file (outside `#[cfg(test)]`)
 * and resolves which functions invoke `require_auth` / `require_auth_for_args`
 * directly or transitively up to `MAX_HELPER_DEPTH` hops (cycle-safe).
 */
function buildAuthorizedHelperSet(lines: string[]): Set<string> {
  const fnBodies = new Map<string, string>();

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i]!.trim();
    if (trimmed.startsWith("#[cfg(test)]")) {
      let depth = 0;
      let entered = false;
      for (let j = i; j < lines.length; j++) {
        const { open, close } = countBraces(lines[j]!);
        if (open > 0) entered = true;
        depth += open - close;
        if (entered && depth <= 0) {
          i = j;
          break;
        }
      }
      continue;
    }

    const match = ANY_FN_REGEX.exec(trimmed);
    if (!match) continue;

    const fnName = match[1]!;
    const bodyLines: string[] = [];
    let depth = 0;
    let enteredBody = false;

    for (let j = i; j < lines.length; j++) {
      const current = lines[j]!;
      bodyLines.push(current);
      const { open, close } = countBraces(current);
      if (open > 0) enteredBody = true;
      depth += open - close;

      if (enteredBody && depth <= 0) {
        i = j;
        break;
      }
      if (!enteredBody && current.includes(";")) {
        i = j;
        break;
      }
    }

    const body = bodyLines.join("\n");
    const existing = fnBodies.get(fnName);
    fnBodies.set(fnName, existing ? `${existing}\n${body}` : body);
  }

  const authorized = new Set<string>();
  const callGraph = new Map<string, Set<string>>();

  for (const [name, body] of fnBodies.entries()) {
    if (AUTH_CALL_REGEX.test(body)) {
      authorized.add(name);
    }
    callGraph.set(name, extractCalledFunctions(body, name));
  }

  // Bounded fixed-point propagation up to MAX_HELPER_DEPTH (cycle-safe)
  for (let hop = 0; hop < MAX_HELPER_DEPTH; hop++) {
    let changed = false;
    for (const [name, callees] of callGraph.entries()) {
      if (authorized.has(name)) continue;
      for (const callee of callees) {
        if (authorized.has(callee)) {
          authorized.add(name);
          changed = true;
          break;
        }
      }
    }
    if (!changed) break;
  }

  return authorized;
}

function scanFnSlice(
  lines: string[],
  startIdx: number,
  endIdx: number,
  authorizedHelpers: ReadonlySet<string>,
): MutatingFn[] {
  const findings: MutatingFn[] = [];

  for (let i = startIdx; i <= endIdx; i++) {
    const trimmed = lines[i]!.trim();
    if (trimmed.startsWith("#[cfg(test)]")) {
      let depth = 0;
      let entered = false;
      for (let j = i; j <= endIdx; j++) {
        const { open, close } = countBraces(lines[j]!);
        if (open > 0) entered = true;
        depth += open - close;
        if (entered && depth <= 0) {
          i = j;
          break;
        }
      }
      continue;
    }

    const match = PUB_FN_REGEX.exec(trimmed);
    if (!match) continue;

    const fnName = match[1]!;
    const startLine = i + 1;
    const bodyLines: string[] = [];
    let depth = 0;
    let enteredBody = false;

    for (let j = i; j <= endIdx; j++) {
      const current = lines[j]!;
      bodyLines.push(current);
      const { open, close } = countBraces(current);
      if (open > 0) enteredBody = true;
      depth += open - close;

      if (enteredBody && depth <= 0) {
        i = j;
        break;
      }
      if (!enteredBody && current.includes(";")) {
        i = j;
        break;
      }
    }

    // Protocol 22 Soroban `__constructor` runs atomically at deployment time
    if (fnName === "__constructor") {
      continue;
    }

    const body = bodyLines.join("\n");
    const mutatesStorage =
      (STORAGE_ACCESS_REGEX.test(body) && MUTATION_CALL_REGEX.test(body)) ||
      /update_current_contract_wasm\s*\(/.test(body);

    if (mutatesStorage) {
      let hasAuth = AUTH_CALL_REGEX.test(body);
      if (!hasAuth) {
        const callees = extractCalledFunctions(body, fnName);
        for (const callee of callees) {
          if (authorizedHelpers.has(callee)) {
            hasAuth = true;
            break;
          }
        }
      }

      findings.push({
        name: fnName,
        line: startLine,
        hasAuth,
      });
    }
  }

  return findings;
}

/**
 * Analyzes Rust contract source for state-mutating public entrypoints.
 * Strips comments and string/raw-string literals first so braces or
 * commented-out `require_auth()` calls cannot skew results.
 * Performs bounded intra-file helper resolution (up to 3 hops, cycle-safe)
 * and scopes analysis to `#[contractimpl]` blocks when present.
 */
export function analyzeRustSource(content: string): MutatingFn[] {
  const stripped = stripRustCommentsAndStrings(content);
  const lines = stripped.split(/\r?\n/);
  const authorizedHelpers = buildAuthorizedHelperSet(lines);

  const hasContractImpl = lines.some((l) => CONTRACTIMPL_REGEX.test(l));
  if (!hasContractImpl) {
    return scanFnSlice(lines, 0, lines.length - 1, authorizedHelpers);
  }

  const findings: MutatingFn[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!CONTRACTIMPL_REGEX.test(lines[i]!)) continue;

    let depth = 0;
    let enteredImpl = false;
    let bodyStart = i + 1;
    let bodyEnd = lines.length - 1;

    for (let j = i + 1; j < lines.length; j++) {
      const { open, close } = countBraces(lines[j]!);
      if (!enteredImpl && open > 0) {
        enteredImpl = true;
        bodyStart = j + 1;
      }
      depth += open - close;
      if (enteredImpl && depth <= 0) {
        bodyEnd = j;
        i = j;
        break;
      }
    }

    if (enteredImpl && bodyStart <= bodyEnd) {
      findings.push(...scanFnSlice(lines, bodyStart, bodyEnd, authorizedHelpers));
    }
  }

  return findings;
}

/**
 * R12: Checks whether state-mutating public functions in Soroban Rust
 * contracts invoke `require_auth()` or `require_auth_for_args()` directly
 * or via an intra-file authorization helper.
 */
export async function r12Check(root: string, options: CheckOptions = {}): Promise<CheckResult> {
  let sorobanFound = options.sorobanCratesFound;
  if (sorobanFound === undefined) {
    const r7Result = await r7Check(root);
    sorobanFound = r7Result.status !== "skipped";
  }

  if (!sorobanFound) {
    return {
      id: "R12",
      title: "Contract State Authorization",
      status: "skipped",
      message: "No Soroban crates found.",
      fix: "Add a Cargo.toml with soroban-sdk if this repository contains Soroban contracts.",
    };
  }

  const rustFiles = await findRustFiles(root);
  const missingAuth: string[] = [];
  const verifiedAuth: string[] = [];

  for (const filePath of rustFiles) {
    const relPath = path.relative(root, filePath).replace(/\\/g, "/");
    if (isRustTestFile(relPath)) continue;

    const content = await readTextFile(filePath);
    if (!content) continue;

    const mutatingFns = analyzeRustSource(content);
    for (const fn of mutatingFns) {
      const ref = `${relPath}:${fn.line}: pub fn ${fn.name}`;
      if (fn.hasAuth) {
        verifiedAuth.push(ref);
      } else {
        missingAuth.push(ref);
      }
    }
  }

  if (missingAuth.length > 0) {
    return {
      id: "R12",
      title: "Contract State Authorization",
      status: "warn",
      message: `Found ${missingAuth.length} state-mutating public function(s) without explicit require_auth().`,
      evidence: missingAuth.slice(0, 10),
      fix: "Invoke address.require_auth() or address.require_auth_for_args() in state-mutating public contract functions.",
    };
  }

  return {
    id: "R12",
    title: "Contract State Authorization",
    status: "pass",
    message:
      verifiedAuth.length > 0
        ? `All ${verifiedAuth.length} state-mutating public function(s) enforce require_auth().`
        : "No unauthenticated state-mutating public functions detected.",
    evidence: verifiedAuth.length > 0 ? verifiedAuth.slice(0, 10) : undefined,
  };
}

r12Check.id = "R12";
r12Check.title = "Contract State Authorization";
