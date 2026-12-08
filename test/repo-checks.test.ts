import { describe, it, expect } from "vitest";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Keypair } from "@stellar/stellar-sdk";
import { r1Check } from "../src/repo/r1.js";
import { r2Check } from "../src/repo/r2.js";
import { r3Check } from "../src/repo/r3.js";
import { r4Check } from "../src/repo/r4.js";
import { r5Check } from "../src/repo/r5.js";
import { r6Check } from "../src/repo/r6.js";
import { r7Check } from "../src/repo/r7.js";
import { r9Check } from "../src/repo/r9.js";
import { r10Check } from "../src/repo/r10.js";
import { detectProjectTypes, runRepoChecks } from "../src/repo/index.js";
import { formatText, formatMarkdown, formatJson } from "../src/report.js";

import type { CheckResult } from "../src/report.js";

const FIXTURES_DIR = path.resolve(__dirname, "fixtures", "repos");

describe("R1 - License check", () => {
  const cases = [
    {
      name: "passes on good repo with Apache-2.0",
      fixture: "good",
      expectedStatus: "pass",
      expectedMessageMatch: /Recognized Apache-2\.0 license/,
    },
    {
      name: "passes on MIT license in bad-contributing",
      fixture: "bad-contributing",
      expectedStatus: "pass",
      expectedMessageMatch: /Recognized MIT license/,
    },
    {
      name: "fails when license is missing",
      fixture: "missing-everything",
      expectedStatus: "fail",
      expectedMessageMatch: /Missing LICENSE/,
    },
  ];

  for (const tc of cases) {
    it(tc.name, async () => {
      const root = path.join(FIXTURES_DIR, tc.fixture);
      const res = await r1Check(root);
      expect(res.id).toBe("R1");
      expect(res.status).toBe(tc.expectedStatus);
      expect(res.message).toMatch(tc.expectedMessageMatch);
    });
  }
});

describe("R2 - README check", () => {
  const cases = [
    {
      name: "passes on good repo with stellar mention and setup heading",
      fixture: "good",
      expectedStatus: "pass",
    },
    {
      name: "fails when README is missing",
      fixture: "missing-everything",
      expectedStatus: "fail",
      expectedMessageMatch: /README\.md does not exist/,
    },
    {
      name: "warns and lists lines on placeholders",
      fixture: "placeholders",
      expectedStatus: "warn",
      verify(res: CheckResult) {
        expect(res.evidence).toBeDefined();
        expect(res.evidence!.length).toBeGreaterThan(0);
        expect(res.evidence!.some((e: string) => e.includes("LIVE_DEMO_URL"))).toBe(true);
        expect(res.evidence!.some((e: string) => e.includes("TODO"))).toBe(true);
        expect(res.evidence!.some((e: string) => e.includes("Lorem ipsum"))).toBe(true);
      },
    },
  ];

  for (const tc of cases) {
    it(tc.name, async () => {
      const root = path.join(FIXTURES_DIR, tc.fixture);
      const res = await r2Check(root);
      expect(res.id).toBe("R2");
      expect(res.status).toBe(tc.expectedStatus);
      if (tc.expectedMessageMatch) {
        expect(res.message).toMatch(tc.expectedMessageMatch);
      }
      if (tc.verify) {
        tc.verify(res);
      }
    });
  }
});

describe("R3 - Contributing guidelines check", () => {
  const cases = [
    {
      name: "passes on good repo with setup, test, and wave mention",
      fixture: "good",
      expectedStatus: "pass",
    },
    {
      name: "fails when CONTRIBUTING.md is missing",
      fixture: "missing-everything",
      expectedStatus: "fail",
      expectedMessageMatch: /CONTRIBUTING\.md does not exist/,
    },
    {
      name: "fails and lists lines on prohibited bounty / claim keywords",
      fixture: "bad-contributing",
      expectedStatus: "fail",
      verify(res: CheckResult) {
        expect(res.evidence).toBeDefined();
        expect(res.evidence!.length).toBeGreaterThan(0);
        expect(res.evidence!.some((e: string) => e.includes("$500"))).toBe(true);
        expect(res.evidence!.some((e: string) => e.includes("/claim"))).toBe(true);
        expect(res.evidence!.some((e: string) => e.includes("paid on merge"))).toBe(true);
      },
    },
  ];

  for (const tc of cases) {
    it(tc.name, async () => {
      const root = path.join(FIXTURES_DIR, tc.fixture);
      const res = await r3Check(root);
      expect(res.id).toBe("R3");
      expect(res.status).toBe(tc.expectedStatus);
      if (tc.expectedMessageMatch) {
        expect(res.message).toMatch(tc.expectedMessageMatch);
      }
      if (tc.verify) {
        tc.verify(res);
      }
    });
  }
});

describe("R4 - Security policy check", () => {
  const cases = [
    {
      name: "passes when SECURITY.md exists",
      fixture: "good",
      expectedStatus: "pass",
    },
    {
      name: "warns when SECURITY.md is missing",
      fixture: "missing-everything",
      expectedStatus: "warn",
      expectedMessageMatch: /SECURITY\.md does not exist/,
    },
  ];

  for (const tc of cases) {
    it(tc.name, async () => {
      const root = path.join(FIXTURES_DIR, tc.fixture);
      const res = await r4Check(root);
      expect(res.id).toBe("R4");
      expect(res.status).toBe(tc.expectedStatus);
      if (tc.expectedMessageMatch) {
        expect(res.message).toMatch(tc.expectedMessageMatch);
      }
    });
  }
});

describe("R5 - Issue templates check", () => {
  const cases = [
    {
      name: "passes on good repo with issue form and valid config.yml",
      fixture: "good",
      expectedStatus: "pass",
    },
    {
      name: "warns when ISSUE_TEMPLATE directory is missing",
      fixture: "missing-everything",
      expectedStatus: "warn",
      expectedMessageMatch: /ISSUE_TEMPLATE/,
    },
  ];

  for (const tc of cases) {
    it(tc.name, async () => {
      const root = path.join(FIXTURES_DIR, tc.fixture);
      const res = await r5Check(root);
      expect(res.id).toBe("R5");
      expect(res.status).toBe(tc.expectedStatus);
      if (tc.expectedMessageMatch) {
        expect(res.message).toMatch(tc.expectedMessageMatch);
      }
    });
  }
});

describe("R6 - CI workflow check", () => {
  const cases = [
    {
      name: "passes on good repo with pull_request trigger and test step",
      fixture: "good",
      expectedStatus: "pass",
    },
    {
      name: "fails when workflows directory is missing",
      fixture: "missing-everything",
      expectedStatus: "fail",
      expectedMessageMatch: /workflows/,
    },
  ];

  for (const tc of cases) {
    it(tc.name, async () => {
      const root = path.join(FIXTURES_DIR, tc.fixture);
      const res = await r6Check(root);
      expect(res.id).toBe("R6");
      expect(res.status).toBe(tc.expectedStatus);
      if (tc.expectedMessageMatch) {
        expect(res.message).toMatch(tc.expectedMessageMatch);
      }
    });
  }
});

describe("R7 - Soroban check", () => {
  it("passes on soroban-good with cargo test, clippy, stellar contract build, and contract tests", async () => {
    const root = path.join(FIXTURES_DIR, "soroban-good");
    const res = await r7Check(root);
    expect(res.id).toBe("R7");
    expect(res.status).toBe("pass");
    expect(res.evidence).toBeDefined();
    expect(res.evidence!.some((e) => e.includes("token-contract") && e.includes("22.0.0"))).toBe(true);
  });

  it("fails on soroban-no-ci when no CI workflow runs cargo test", async () => {
    const root = path.join(FIXTURES_DIR, "soroban-no-ci");
    const res = await r7Check(root);
    expect(res.id).toBe("R7");
    expect(res.status).toBe("fail");
    expect(res.message).toMatch(/no CI workflow runs 'cargo test'/i);
  });

  it("skips on good repo when no Soroban crates exist", async () => {
    const root = path.join(FIXTURES_DIR, "good");
    const res = await r7Check(root);
    expect(res.id).toBe("R7");
    expect(res.status).toBe("skipped");
    expect(res.message).toMatch(/no Soroban crates/i);
  });

  it("warns when cargo test runs but clippy is missing in CI", async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "waveforge-r7-clippy-"));
    try {
      await fs.writeFile(path.join(tmp, "Cargo.toml"), '[dependencies]\nsoroban-sdk = "22.0.0"\n');
      const wfDir = path.join(tmp, ".github", "workflows");
      await fs.mkdir(wfDir, { recursive: true });
      await fs.writeFile(path.join(wfDir, "ci.yml"), "jobs:\n  t:\n    steps:\n      - run: cargo test\n");
      const res = await r7Check(tmp);
      expect(res.status).toBe("warn");
      expect(res.message).toMatch(/no CI workflow runs clippy/i);
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  it("warns when cargo test and clippy run but stellar contract build is missing", async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "waveforge-r7-build-"));
    try {
      await fs.writeFile(path.join(tmp, "Cargo.toml"), '[dependencies]\nsoroban-sdk = "22.0.0"\n');
      const wfDir = path.join(tmp, ".github", "workflows");
      await fs.mkdir(wfDir, { recursive: true });
      await fs.writeFile(path.join(wfDir, "ci.yml"), "jobs:\n  t:\n    steps:\n      - run: cargo test\n      - run: cargo clippy\n");
      const res = await r7Check(tmp);
      expect(res.status).toBe("warn");
      expect(res.message).toMatch(/no CI workflow runs 'stellar contract build'/i);
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  it("warns when all CI steps exist but contract crate has no tests", async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "waveforge-r7-notests-"));
    try {
      await fs.writeFile(path.join(tmp, "Cargo.toml"), '[dependencies]\nsoroban-sdk = "22.0.0"\n');
      const wfDir = path.join(tmp, ".github", "workflows");
      await fs.mkdir(wfDir, { recursive: true });
      await fs.writeFile(path.join(wfDir, "ci.yml"), "jobs:\n  t:\n    steps:\n      - run: cargo test\n      - run: cargo clippy\n      - run: stellar contract build\n");
      const res = await r7Check(tmp);
      expect(res.status).toBe("warn");
      expect(res.message).toMatch(/no contract crate has #\[cfg\(test\)\]/i);
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  it("warns on soroban-sdk major-version skew across workspace crates (#21)", async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "waveforge-r7-skew-"));
    try {
      await fs.mkdir(path.join(tmp, "contracts", "a", "src"), { recursive: true });
      await fs.mkdir(path.join(tmp, "contracts", "b", "src"), { recursive: true });
      await fs.writeFile(
        path.join(tmp, "contracts", "a", "Cargo.toml"),
        '[package]\nname = "a"\nversion = "0.1.0"\n[dependencies]\nsoroban-sdk = "21.7.0"\n',
      );
      await fs.writeFile(path.join(tmp, "contracts", "a", "src", "test.rs"), "#[test] fn ok() {}\n");
      await fs.writeFile(
        path.join(tmp, "contracts", "b", "Cargo.toml"),
        '[package]\nname = "b"\nversion = "0.1.0"\n[dependencies]\nsoroban-sdk = "22.0.0"\n',
      );
      const wfDir = path.join(tmp, ".github", "workflows");
      await fs.mkdir(wfDir, { recursive: true });
      await fs.writeFile(
        path.join(wfDir, "ci.yml"),
        "jobs:\n  t:\n    steps:\n      - run: cargo test\n      - run: cargo clippy\n      - run: stellar contract build\n",
      );

      const res = await r7Check(tmp);
      expect(res.status).toBe("warn");
      expect(res.message).toContain("major-version skew");
      expect(res.message).toContain("v21");
      expect(res.message).toContain("v22");
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });
});

describe("R9 - Wasm target check", () => {
  it("warns on old-target fixture with file:line evidence and hint", async () => {
    const root = path.join(FIXTURES_DIR, "old-target");
    const res = await r9Check(root);
    expect(res.id).toBe("R9");
    expect(res.status).toBe("warn");
    expect(res.message).toMatch(/deprecated target 'wasm32-unknown-unknown'/i);
    expect(res.fix).toMatch(/wasm32v1-none/);
    expect(res.evidence).toBeDefined();
    expect(res.evidence!.length).toBeGreaterThanOrEqual(4);
    expect(res.evidence!.some((e) => e.startsWith("README.md:") && e.includes("wasm32-unknown-unknown"))).toBe(true);
    expect(res.evidence!.some((e) => e.startsWith("Makefile:") && e.includes("wasm32-unknown-unknown"))).toBe(true);
    expect(res.evidence!.some((e) => e.startsWith("scripts/build.sh:") && e.includes("wasm32-unknown-unknown"))).toBe(true);
    expect(res.evidence!.some((e) => e.startsWith("docs/build.md:") && e.includes("wasm32-unknown-unknown"))).toBe(true);
  });

  it("passes on good fixture without deprecated target", async () => {
    const root = path.join(FIXTURES_DIR, "good");
    const res = await r9Check(root);
    expect(res.id).toBe("R9");
    expect(res.status).toBe("pass");
    expect(res.message).toMatch(/no references to deprecated target/i);
  });
});

describe("R10 - Secrets and environment check", () => {
  const leakedDir = path.join(FIXTURES_DIR, "leaked-seed");

  it("passes on good fixture with no secrets or forbidden env files", async () => {
    const root = path.join(FIXTURES_DIR, "good");
    const res = await r10Check(root);
    expect(res.id).toBe("R10");
    expect(res.status).toBe("pass");
    expect(res.message).toMatch(/no committed secret seeds/i);
  });

  it("allows .env.example without flagging as failure", async () => {
    const res = await r10Check(leakedDir);
    expect(res.id).toBe("R10");
    expect(res.status).toBe("pass");
  });

  it("fails on leaked-seed fixture with generated seed, masks value, and never outputs raw seed", async () => {
    const keypair = Keypair.random();
    const rawSeed = keypair.secret();
    const last4 = rawSeed.slice(-4);
    const expectedMasked = `SXXXX...${last4}`;
    const testSecretFile = path.join(leakedDir, "deploy_key.txt");

    try {
      await fs.writeFile(testSecretFile, `SECRET_KEY=${rawSeed}\n`);

      const res = await r10Check(leakedDir);
      expect(res.id).toBe("R10");
      expect(res.status).toBe("fail");
      expect(res.message).toMatch(/committed secrets/i);
      expect(res.evidence).toBeDefined();

      const secretEvidence = res.evidence!.find((e) => e.includes(expectedMasked));
      expect(secretEvidence).toBeDefined();
      expect(secretEvidence).toMatch(/deploy_key\.txt:1: SXXXX\.\.\./);

      // Verify that the full raw seed NEVER appears anywhere in result
      const serialized = JSON.stringify(res);
      expect(serialized).not.toContain(rawSeed);
      expect(res.message).not.toContain(rawSeed);
      expect(res.fix ?? "").not.toContain(rawSeed);
      for (const item of res.evidence!) {
        expect(item).not.toContain(rawSeed);
      }

      // Verify formatters never output the full raw seed
      const dummyReport = {
        kind: "repo" as const,
        target: leakedDir,
        score: 0,
        results: [res],
        generatedAt: new Date().toISOString(),
      };
      const textOutput = formatText(dummyReport);
      const markdownOutput = formatMarkdown(dummyReport);
      const jsonOutput = formatJson(dummyReport);

      expect(textOutput).not.toContain(rawSeed);
      expect(markdownOutput).not.toContain(rawSeed);
      expect(jsonOutput).not.toContain(rawSeed);
      expect(jsonOutput).toContain(expectedMasked);
    } finally {
      await fs.rm(testSecretFile, { force: true });
    }
  });

  it("fails on unpermitted committed .env file", async () => {
    const envFile = path.join(leakedDir, ".env");
    try {
      await fs.writeFile(envFile, "FOO=bar\n");
      const res = await r10Check(leakedDir);
      expect(res.status).toBe("fail");
      expect(res.evidence).toBeDefined();
      expect(res.evidence!.some((e) => e.includes(".env:1: committed environment file"))).toBe(true);
    } finally {
      await fs.rm(envFile, { force: true });
    }
  });
});

describe("runRepoChecks across fixtures", () => {
  it("runs on good fixture with passing R1 to R6 checks", async () => {
    const report = await runRepoChecks(path.join(FIXTURES_DIR, "good"));
    expect(report.kind).toBe("repo");
    const r1ToR6 = report.results.slice(0, 6);
    expect(r1ToR6.every((r) => r.status === "pass")).toBe(true);
    expect(report.score).toBe(100);
  });

  it("runs on missing-everything fixture with expected failures and warnings", async () => {
    const report = await runRepoChecks(path.join(FIXTURES_DIR, "missing-everything"));
    expect(report.kind).toBe("repo");
    const statuses = Object.fromEntries(report.results.map((r) => [r.id, r.status]));
    expect(statuses["R1"]).toBe("fail");
    expect(statuses["R2"]).toBe("fail");
    expect(statuses["R3"]).toBe("fail");
    expect(statuses["R4"]).toBe("warn");
    expect(statuses["R5"]).toBe("warn");
    expect(statuses["R6"]).toBe("fail");
  });

  it("applies .waveforgerc.json skip overrides while never allowing R10 to be skipped (#23)", async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "waveforge-rc-"));
    try {
      await fs.writeFile(
        path.join(tmp, ".waveforgerc.json"),
        JSON.stringify({ skip: ["R4", "R10", "r13"], minTtlLedgers: 12000 }),
      );
      await fs.writeFile(path.join(tmp, ".env"), "SECRET=1\n");

      const report = await runRepoChecks(tmp, { offline: true });
      const byId = new Map(report.results.map((r) => [r.id, r]));
      expect(byId.get("R4")?.status).toBe("skipped");
      expect(byId.get("R4")?.message).toContain(".waveforgerc.json");
      expect(byId.get("R13")?.status).toBe("skipped");
      // R10 MUST still run and fail on committed .env despite being in skip list
      expect(byId.get("R10")?.status).toBe("fail");

      // Malformed JSON should be ignored safely without throwing
      await fs.writeFile(path.join(tmp, ".waveforgerc.json"), "{ invalid json");
      const malformedReport = await runRepoChecks(tmp, { offline: true });
      expect(malformedReport.results).toHaveLength(13);
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });
});

describe("R6 - Go language detection and CI verification (#9)", () => {
  it("detects Go project type via go.mod and supports hybrid repositories", async () => {
    expect(await detectProjectTypes(path.join(FIXTURES_DIR, "go-project"))).toContain("go");
    const hybridTypes = await detectProjectTypes(path.join(FIXTURES_DIR, "go-project-no-test"));
    expect(hybridTypes).toContain("go");
    expect(hybridTypes).toContain("node");
    expect(await detectProjectTypes(path.join(FIXTURES_DIR, "good"))).not.toContain("go");
  });

  it("passes on go-project with pull_request workflow running go test and golangci-lint", async () => {
    const res = await r6Check(path.join(FIXTURES_DIR, "go-project"));
    expect(res.id).toBe("R6");
    expect(res.status).toBe("pass");
    expect(res.message).toMatch(/go test/i);
    expect(res.evidence?.some((e) => e.includes("go.mod"))).toBe(true);
  });

  it("warns on go-project-no-lint when go test runs but Go linter is omitted", async () => {
    const res = await r6Check(path.join(FIXTURES_DIR, "go-project-no-lint"));
    expect(res.id).toBe("R6");
    expect(res.status).toBe("warn");
    expect(res.message).toMatch(/golangci-lint|staticcheck/i);
    expect(res.fix).toMatch(/golangci-lint|staticcheck/i);
  });

  it("fails on hybrid go-project-no-test when CI runs npm test but omits go test", async () => {
    const res = await r6Check(path.join(FIXTURES_DIR, "go-project-no-test"));
    expect(res.id).toBe("R6");
    expect(res.status).toBe("fail");
    expect(res.message).toMatch(/go test/i);
  });

  it("passes when Go CI uses staticcheck in run step and integrates via runRepoChecks", async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "waveforge-go-staticcheck-"));
    try {
      await fs.writeFile(path.join(tmp, "go.mod"), "module example.com/test\n\ngo 1.22\n");
      const wfDir = path.join(tmp, ".github", "workflows");
      await fs.mkdir(wfDir, { recursive: true });
      await fs.writeFile(
        path.join(wfDir, "ci.yml"),
        "on: pull_request\njobs:\n  ci:\n    steps:\n      - run: go test ./...\n      - run: staticcheck ./...\n",
      );
      const report = await runRepoChecks(tmp, { offline: true });
      const r6 = report.results.find((r) => r.id === "R6");
      expect(r6?.status).toBe("pass");
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });
});
