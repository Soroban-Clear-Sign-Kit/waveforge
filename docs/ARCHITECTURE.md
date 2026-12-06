# WaveForge Architecture

WaveForge is a deterministic, offline-safe TypeScript library and CLI for evaluating Soroban/Stellar repositories and linting issue Markdown before Stellar Wave participation.

## Data Flow

```mermaid
flowchart LR
  CLI["CLI (src/cli.ts)\nrepo | issue | init-action"] --> RepoRunner["runRepoChecks\n(src/repo/index.ts)"]
  CLI --> IssueRunner["runIssueLint\n(src/issue/index.ts)"]
  CLI --> InitAction["initAction\n(src/init-action.ts)"]
  API["Public Library API\n(src/index.ts)"] --> RepoRunner
  API --> IssueRunner

  RepoRunner --> Checks["Checks R1-R13\n(src/repo/r1.ts .. r13.ts)"]
  Checks --> RustScan["Rust Comment/String Stripper\n(src/repo/rust-scan.ts)"]
  Checks --> StellarRPC["Lazy @stellar/stellar-sdk\n(R8 RPC + R10 StrKey)"]

  IssueRunner --> Rules["Issue Rules I1-I7, S1-S3, F1\n(src/issue/rules.ts)"]

  RepoRunner --> Report["Report Model & Scoring\n(src/report.ts)"]
  IssueRunner --> Report

  Report --> Formatters["Formatters\nText | Markdown | JSON | SARIF v2.1.0"]
```

## Key Design Decisions

1. **Strict Scope Boundary**: `waveforge` owns check logic, issue rules, report formatting, CLI, and the public library API. GitHub Action bundling, PR comments, and job summaries live in [`waveforge-action`](https://github.com/Soroban-Clear-Sign-Kit/waveforge-action).
2. **Lazy Stellar SDK Loading**: `@stellar/stellar-sdk` is dynamically imported only inside `R8` (when contract IDs are found) and `R10` (when a candidate `S...` seed matches). Non-RPC commands (`--help`, `issue`, `init-action`, and repos without contract IDs) pay zero SDK startup cost.
3. **Deterministic & Offline-Safe**: Network-dependent checks (`R8`) return `"skipped"` (never `"pass"`) when `--offline` is set, when mainnet is targeted without `--rpc-url`, or when the RPC endpoint fails or times out. Skipped checks are excluded from the score denominator.
4. **Secret Masking Invariant**: `R10` validates Ed25519 secret seeds via `StrKey.isValidEd25519SecretSeed` and masks every match as `SXXXX...last4` before it enters `CheckResult`, guaranteeing raw secrets never appear in Text, Markdown, JSON, or SARIF output.
5. **Comment- & String-Aware Rust Scanning**: `R11` and `R12` share `src/repo/rust-scan.ts`, which strips line/nested-block comments and string/raw-string/char literals while preserving line numbers, skips `test.rs`/`tests/` and `#[cfg(test)]` blocks, and scopes `R12` to `#[contractimpl]` blocks when present.

## Directory Layout

| Path | Responsibility |
| :--- | :--- |
| `src/index.ts` | Constrained public library export surface (7 functions + 5 types). |
| `src/cli.ts` | Argument parsing (`node:util` `parseArgs`), command dispatch, exit codes `0`/`1`/`2`. |
| `src/repo/r1.ts`–`r13.ts` | Individual repository readiness checks (`R1`–`R13`). |
| `src/repo/rust-scan.ts` | Shared Rust comment/string stripper and test-file filter for `R11`/`R12`. |
| `src/issue/rules.ts` | Markdown parser and rules `I1`–`I7`, `S1`–`S3`, `F1`. |
| `src/report.ts`, `src/sarif.ts` | Report types, percentage scoring, and Text/Markdown/JSON/SARIF v2.1.0 formatters. |
| `src/fix.ts`, `src/init-action.ts` | Opt-in scaffolding (`--fix`) and GitHub Actions workflow generator (`init-action`). |
| `examples/soroban-demo/` | Self-contained Soroban demo repo + sample issue runnable in under 5 minutes. |
| `test/` | Unit, integration, snapshot, and deterministic property-based fuzz tests. |
