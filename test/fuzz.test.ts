import { describe, it, expect } from "vitest";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Keypair, StrKey } from "@stellar/stellar-sdk";
import {
  runIssueLint,
  runRepoChecks,
  formatText,
  formatMarkdown,
  formatJson,
  formatSarif,
  type Report,
} from "../src/index.js";
import { analyzeRustSource } from "../src/repo/r12.js";
import { stripRustCommentsAndStrings } from "../src/repo/rust-scan.js";
import { r8Check, type RpcClientLike } from "../src/repo/r8.js";
import { r10Check } from "../src/repo/r10.js";

/** Deterministic Mulberry32 PRNG so fuzz tests are 100% reproducible across runs. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)]!;
}

describe("Property-based / fuzz tests and failure-path regressions", () => {
  it("fuzzes runIssueLint and all formatters across 100 adversarial Markdown inputs", async () => {
    const rng = mulberry32(0x57415645);
    const fragments = [
      "# Title\n",
      "## Description\n",
      "## Requirements\n",
      "## Done when\n",
      "## Files to touch\n",
      "## Suggested execution\n",
      "- [ ] item\n",
      "- [x] done\n",
      "1. step one\n",
      "contracts/vault/src/lib.rs\n",
      "src/components/Button.tsx UI screenshot\n",
      "Complexity: High\n",
      "Complexity: 100 points\n",
      "require_auth cargo test stellar contract build\n",
      "```rust\nfn x() { let s = \"}\"; }\n```\n",
      "\r\n\r\n",
      "   \t   \n",
      "🚀 Soroban ✨\n",
      "a".repeat(200) + "\n",
      "### \n",
    ];

    for (let trial = 0; trial < 100; trial++) {
      const count = Math.floor(rng() * 14);
      const doc = Array.from({ length: count }, () => pick(rng, fragments)).join("");

      const report = await runIssueLint(doc, { filePath: `fuzz-${trial}.md` });
      expect(report.kind).toBe("issue");
      expect(report.results).toHaveLength(11);
      expect(Number.isInteger(report.score)).toBe(true);
      expect(report.score).toBeGreaterThanOrEqual(0);
      expect(report.score).toBeLessThanOrEqual(100);

      for (const r of report.results) {
        expect(r.id.length).toBeGreaterThan(0);
        expect(r.title.length).toBeGreaterThan(0);
        expect(r.message.length).toBeGreaterThan(0);
        expect(["pass", "warn", "fail", "skipped"]).toContain(r.status);
      }

      // All formatters must succeed and JSON/SARIF must parse cleanly
      expect(formatText(report).length).toBeGreaterThan(0);
      expect(formatMarkdown(report).length).toBeGreaterThan(0);
      const parsedJson = JSON.parse(formatJson(report)) as Report;
      expect(parsedJson.score).toBe(report.score);
      const parsedSarif = JSON.parse(formatSarif(report)) as { version: string };
      expect(parsedSarif.version).toBe("2.1.0");
    }
  });

  it("fuzzes Rust comment/string stripper and R12 analyzer across 100 adversarial Rust snippets", () => {
    const rng = mulberry32(0x52555354);
    const tokens = [
      "#[contractimpl]\nimpl C {\n",
      "pub fn foo(env: Env, a: Address) {\n",
      "pub fn __constructor(env: Env) {\n",
      "env.storage().instance().set(&1, &2);\n",
      "a.require_auth();\n",
      "// a.require_auth(); }\n",
      "/* nested /* comment } */ still */\n",
      "/* unclosed block comment {\n",
      'let s = "brace } and { and \\"quote\\"";\n',
      'let raw = r#"raw } string { require_auth()"#;\n',
      "let ch = '{'; let ch2 = '\\'';\n",
      "fn life<'a>(x: &'a str) -> &'a str { x }\n",
      "#[cfg(test)]\nmod t {\n pub fn helper(env: Env) { env.storage().instance().set(&1, &2); }\n}\n",
      "}\n",
      "{\n",
      ";\n",
    ];

    for (let trial = 0; trial < 100; trial++) {
      const count = 1 + Math.floor(rng() * 12);
      const src = Array.from({ length: count }, () => pick(rng, tokens)).join("");

      const stripped = stripRustCommentsAndStrings(src);
      // Line count invariant: stripping must never add or remove newlines
      expect(stripped.split("\n").length).toBe(src.split("\n").length);

      const findings = analyzeRustSource(src);
      const totalLines = src.split(/\r?\n/).length;
      for (const fn of findings) {
        expect(fn.name.length).toBeGreaterThan(0);
        expect(fn.line).toBeGreaterThanOrEqual(1);
        expect(fn.line).toBeLessThanOrEqual(totalLines);
        expect(typeof fn.hasAuth).toBe("boolean");
      }
    }
  });

  it("never leaks raw Stellar secret seeds across R10 and all report formatters (25 random keypairs)", async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "waveforge-fuzz-r10-"));
    try {
      for (let i = 0; i < 25; i++) {
        const secret = Keypair.random().secret();
        const masked = `SXXXX...${secret.slice(-4)}`;
        const filePath = path.join(tmpDir, `leak-${i}.txt`);
        await fs.writeFile(filePath, `STELLAR_SECRET=${secret}\n`, "utf-8");

        const result = await r10Check(tmpDir);
        expect(result.status).toBe("fail");

        const report: Report = {
          kind: "repo",
          target: tmpDir,
          score: 0,
          results: [result],
          generatedAt: "2026-12-05T00:00:00.000Z",
        };

        const outputs = [
          result.message,
          ...(result.evidence ?? []),
          formatText(report),
          formatMarkdown(report),
          formatJson(report),
          formatSarif(report),
        ];

        for (const out of outputs) {
          expect(out).not.toContain(secret);
        }
        expect(result.evidence?.some((e) => e.includes(masked))).toBe(true);

        await fs.rm(filePath);
      }
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("handles R8 failure paths: non-Error RPC throws, empty/malformed responses, and corrupted StrKeys", async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "waveforge-fuzz-r8-"));
    try {
      const validBytes = new Uint8Array(32).fill(0x55);
      const validId = StrKey.encodeContract(validBytes);
      // Corrupt last character to break CRC16 checksum while keeping base32 alphabet
      const lastChar = validId.at(-1)!;
      const corruptedLast = lastChar === "A" ? "B" : "A";
      const corruptedId = validId.slice(0, -1) + corruptedLast;

      // 1. Corrupted StrKey must warn without calling RPC
      await fs.writeFile(path.join(tmpDir, "README.md"), `Contract: ${corruptedId}\n`);
      let rpcCalled = false;
      const spyRpc: RpcClientLike = {
        async getLedgerEntries() {
          rpcCalled = true;
          return { latestLedger: 1, entries: [] };
        },
      };
      const invalidRes = await r8Check(tmpDir, { rpc: spyRpc });
      expect(rpcCalled).toBe(false);
      expect(invalidRes.status).toBe("warn");

      // 2. Non-Error rejection from RPC must return skipped (never pass, never throw)
      await fs.writeFile(path.join(tmpDir, "README.md"), `Contract: ${validId}\n`);
      const nonErrorRpc: RpcClientLike = {
        async getLedgerEntries() {
          throw "socket hang up";
        },
      };
      const skippedRes = await r8Check(tmpDir, { rpc: nonErrorRpc });
      expect(skippedRes.status).toBe("skipped");
      expect(skippedRes.message).toContain("socket hang up");

      // 3. Malformed response with undefined entries must not crash
      const malformedRpc: RpcClientLike = {
        async getLedgerEntries() {
          return {
            latestLedger: 100,
            entries: undefined as unknown as [],
          };
        },
      };
      const malformedRes = await r8Check(tmpDir, { rpc: malformedRpc });
      expect(malformedRes.status).toBe("fail");
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("handles SARIF formatting edge cases without emitting invalid regions", () => {
    const report: Report = {
      kind: "repo",
      target: ".",
      score: 50,
      generatedAt: "2026-12-05T00:00:00.000Z",
      results: [
        {
          id: "R10",
          title: "Secrets",
          status: "fail",
          message: "Leaked key",
          evidence: [
            "src\\nested\\file.ts:0: zero line should be ignored",
            "src\\nested\\file.ts:12: valid line with windows slashes",
            "no-line-number-here",
          ],
        },
      ],
    };

    const parsed = JSON.parse(formatSarif(report)) as {
      runs: Array<{
        results: Array<{
          locations: Array<{
            physicalLocation: {
              artifactLocation: { uri: string };
              region?: { startLine: number };
            };
          }>;
        }>;
      }>;
    };

    const locs = parsed.runs[0]!.results[0]!.locations;
    expect(locs).toHaveLength(1);
    expect(locs[0]!.physicalLocation.artifactLocation.uri).toBe("src/nested/file.ts");
    expect(locs[0]!.physicalLocation.region?.startLine).toBe(12);
  });

  it("verifies examples/soroban-demo passes all offline repo checks and sample issue lint", async () => {
    const demoDir = path.resolve("examples/soroban-demo");
    const repoReport = await runRepoChecks(demoDir, { offline: true });
    expect(repoReport.score).toBe(100);
    expect(repoReport.summary?.fail).toBe(0);
    expect(repoReport.summary?.warn).toBe(0);
    expect(repoReport.summary?.pass).toBe(12);
    expect(repoReport.summary?.skipped).toBe(1); // R8 skipped offline

    const issueContent = await fs.readFile(path.join(demoDir, "sample-issue.md"), "utf-8");
    const issueReport = await runIssueLint(issueContent, { filePath: "sample-issue.md" });
    expect(issueReport.score).toBe(100);
    expect(issueReport.summary?.fail).toBe(0);
    expect(issueReport.summary?.warn).toBe(0);
    expect(issueReport.summary?.pass).toBe(10); // I1-I7 + S1-S3
    expect(issueReport.summary?.skipped).toBe(1); // F1
  });
});
