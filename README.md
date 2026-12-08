# WaveForge

WaveForge is a TypeScript library and CLI tool that helps Soroban repository maintainers verify repository readiness and contributor workflows before participating in Stellar Wave reward pools. It inspects repository structure, CI workflows, and safety policies, and verifies on-chain that contract IDs documented in READMEs and docs exist on the target Stellar network.

[![npm version](https://img.shields.io/npm/v/waveforge-stellar.svg)](https://www.npmjs.com/package/waveforge-stellar)
[![license](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![node version](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)](package.json)

**Current release**: `v0.4.0` · **Network**: Stellar testnet, futurenet, and mainnet (read-only) · **Architecture**: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · **End-to-End Demo**: [examples/soroban-demo/](examples/soroban-demo/README.md)

---

## Quick Start

Run repository readiness checks immediately on any repository without prior installation:

```bash
npx waveforge-stellar repo .
```

You can also install WaveForge globally or as a project devDependency:

```bash
# Global install
npm install -g waveforge-stellar

# Or project dependency
pnpm add -D waveforge-stellar
# or
npm install --save-dev waveforge-stellar
```

---

## CLI Usage

The `waveforge` binary provides three primary commands: `repo`, `issue`, and `init-action`.

### 1. Repository Readiness (`waveforge repo`)

Evaluates the target Soroban/Stellar repository against all checks R1 through R13.

```bash
# Run readiness checks on the current repository
waveforge repo .

# Run on a specific repository path
waveforge repo /path/to/soroban-project

# Scaffold missing community files and issue templates
waveforge repo . --fix

# Run offline (network checks return skipped instead of failing)
waveforge repo . --offline

# Specify target Stellar network, custom RPC endpoint, and TTL warning threshold
waveforge repo . --network=testnet --min-ttl-ledgers=17280
waveforge repo . --network=futurenet
waveforge repo . --network=mainnet --rpc-url=https://mainnet.sorobanrpc.com

# Format output as JSON, Markdown, or SARIF v2.1.0
waveforge repo . --json
waveforge repo . --markdown
waveforge repo . --format=sarif

# Enforce a minimum score threshold (exits with 1 if below threshold)
waveforge repo . --min-score=90
```

### 2. Issue Markdown Linter (`waveforge issue`)

Validates an issue Markdown file or standard input stream against rules I1–I7, S1–S3, and F1 before submitting to a Wave reward pool. Computes suggested complexity and warns on divergences.

```bash
# Lint an issue draft file
waveforge issue ./docs/issues/001-soroban-token.md

# Lint an issue from standard input
cat issue.md | waveforge issue -

# Override or specify issue title
waveforge issue ./issue.md --title="Add staking contract"

# Output formatted JSON or Markdown report
waveforge issue ./issue.md --json
waveforge issue ./issue.md --markdown

# Require a minimum score threshold
waveforge issue ./issue.md --min-score=90
```

### 3. Initialize Action Workflow (`waveforge init-action`)

Sets up GitHub Actions automation by generating `.github/workflows/waveforge.yml` configured to run `waveforge-action`:

```bash
# Initialize .github/workflows/waveforge.yml with default action ref
waveforge init-action

# Overwrite an existing workflow file
waveforge init-action --force

# Use a custom action reference
waveforge init-action --force --ref=my-org/waveforge-action@v1
```

---

## Repository Readiness Checks (R1–R13)

Every check has an id, a title, a one-line message, and a fix. Network checks return `skipped` when `--offline` is set or the network is unreachable. Secrets are masked as `SXXXX...last4`.

| ID | What It Evaluates | Why It Matters for Wave Contributors |
| :--- | :--- | :--- |
| **`R1`** | **License Specification**: Standard open-source license (`LICENSE`, `LICENSE.md`, `COPYING`). | Ensures contributors and users have unambiguous open-source rights to view, fork, and build on code. |
| **`R2`** | **README Documentation**: `README.md` presence, setup instructions, Stellar/Soroban mention, and absence of placeholder text. | Equips contributors with clear onboarding instructions to build, run, and understand project deliverables. |
| **`R3`** | **Contributing Guidelines**: `CONTRIBUTING.md` with setup/testing guidance, Stellar Wave mention, and forbids dollar amounts or `/claim`. | Sets transparent expectations for task applications, review criteria, and Wave-compliant workflows without bounty haggling. |
| **`R4`** | **Security Policy**: `SECURITY.md` presence with clear vulnerability reporting instructions. | Provides security researchers a responsible, private disclosure channel to report contract or code vulnerabilities. |
| **`R5`** | **Issue Templates**: Structured YAML forms in `.github/ISSUE_TEMPLATE` and `config.yml` with `blank_issues_enabled: false`. | Guides contributors to file structured issues with actionable reproduction steps, expected behavior, and scope boundaries. |
| **`R6`** | **CI Workflow Automation**: Automated GitHub Actions workflow triggered on `pull_request` with an automated test step. | Verifies contributor PRs automatically run test suites, catching regressions before maintainer review. |
| **`R7`** | **Soroban Contracts and CI**: Detects `soroban-sdk` crates; verifies CI runs `cargo test`, `clippy`, and `stellar contract build`, verifies contract tests exist, and warns on `soroban-sdk` major-version skew across workspace crates. | Maintains high smart contract code quality, type safety, and verifiable compilation in CI pipelines. |
| **`R8`** | **On-Chain Contract Verification**: Discovers contract IDs in `README.md`, `docs/*.md`, `deployments.json`, and `stellar.toml`; validates SEP-1 `stellar.toml` syntax & `NETWORK_PASSPHRASE`; verifies live instances, backing `contractCode` Wasm entries, and remaining TTL buffer via Stellar RPC (`testnet`, `futurenet`, `mainnet`; offline-safe). | Validates that documented contract addresses and their backing Wasm code are live on-chain and not about to archive. |
| **`R9`** | **Wasm Compilation Target**: Scans docs and scripts for deprecated `wasm32-unknown-unknown` target. | Prevents broken builds and compilation mismatches by ensuring projects target current Stellar CLI standards (`wasm32v1-none`). |
| **`R10`** | **Secret Key and Environment Safety**: Scans tracked files for Stellar secret seeds (`S...`) and committed `.env` files (except `.env.example`). Never skippable via `.waveforgerc.json`. | Protects repositories from leaked cryptographic credentials, compromised test accounts, and accidental secret commits. |
| **`R11`** | **Contract Storage TTL Extension**: Scans non-test Soroban Rust sources (ignoring comments, `test.rs`, and `#[cfg(test)]`) for `extend_ttl` calls and reports covered storage tiers (`instance`, `persistent`, `temporary`). | Ensures deployed Soroban contracts actively manage storage lifetimes to avoid state archival under Protocol 20+. |
| **`R12`** | **Contract State Authorization**: Uses a comment- and string-aware Rust scanner scoped to `#[contractimpl]` blocks with intra-file helper call resolution (up to 3 hops, cycle-safe) to check state-mutating `pub fn` entrypoints (excluding `__constructor`) for `require_auth` / `require_auth_for_args`. | Catches missing caller authorization checks in public contract entrypoints before deployment. |
| **`R13`** | **Automated Deployment Scripts**: Detects `scripts/deploy.*`, `package.json` deploy scripts, and `Makefile` `deploy:` targets. | Provides contributors with reproducible testnet deployment workflows out of the box. |

---

## Issue Linting Rules (I1–I7, S1–S3, F1)

Before issues are submitted to a Stellar Wave reward pool, `waveforge issue` verifies markdown structure, scope limits, and technical requirements:

### Standard Issue Rules (I1–I7)

| Rule | Title | Requirement | Severity | Fix |
| :--- | :--- | :--- | :--- | :--- |
| **`I1`** | **Context and Description** | Must contain a `## Description`, `## Context`, or `## Background` section, or an opening paragraph of at least 30 words. | **Fail** | Add a context section or expand opening paragraph to >= 30 words. |
| **`I2`** | **Requirements Specification** | Must contain a list under a `## Requirements` or `## Requirements and context` heading. | **Warn** | Add a bulleted or numbered requirements list. |
| **`I3`** | **Acceptance Criteria** | Must contain a `## Done when` or `## Acceptance criteria` heading with at least 2 `- [ ]` checklist items. | **Fail** | Add a checklist with at least 2 actionable verification checkboxes. |
| **`I4`** | **Files to Touch** | Must reference file paths (containing `/` and extension, or trailing `/`) or a `## Files to touch` heading. | **Warn** | Specify affected paths (e.g. `src/` or `src/index.ts`) or add a `Files to touch` section. |
| **`I5`** | **Suggested Execution** | Must include a `## Suggested execution` section or numbered steps. | **Warn** | Add execution steps outlining implementation sequence. |
| **`I6`** | **Complexity Estimation** | Must state complexity (`Trivial`, `Medium`, `High`, or `100`/`150`/`200` points) matching suggested complexity. | **Warn** | Align stated complexity with suggested scope assessment. |
| **`I7`** | **Scope Limits** | Issue scope must remain under 15 checklist items and under 1,200 words. | **Warn** | Split large issues into smaller, focused tasks. |

### Stellar & Smart Contract Specific Rules (S1–S3)
*Active when text references `.rs`, `contracts/`, `soroban`, `require_auth`, or `"smart contract"` (otherwise `skipped`)*

| Rule | Title | Requirement | Severity | Fix |
| :--- | :--- | :--- | :--- | :--- |
| **`S1`** | **State Change Authorization** | Must specify who must authorize state changes (e.g. `require_auth`). | **Fail** | Document caller/admin authorization requirements. |
| **`S2`** | **Contract Tests** | Must require automated contract tests (e.g. `cargo test`, unit or integration tests). | **Fail** | Add automated test requirements for contract code. |
| **`S3`** | **Contract Build and Size** | Should require `stellar contract build` or a Wasm size check. | **Warn** | Add build verification or Wasm size check steps. |

### Frontend & UI Rule (F1)
*Active when text references `.tsx`, `UI`, `page`, or `component` (otherwise `skipped`)*

| Rule | Title | Requirement | Severity | Fix |
| :--- | :--- | :--- | :--- | :--- |
| **`F1`** | **UI Visual Verification** | Must request screenshots or a screen recording in the PR. | **Warn** | Require screenshots or demo recordings for visual proof. |

---

## Programmatic Library API

`waveforge-stellar` exports a minimal, deterministic TypeScript library API. See [docs/API.md](docs/API.md) for full specifications, options, and offline-safety guarantees.

```typescript
import { runRepoChecks, runIssueLint, score, formatText } from "waveforge-stellar";

// 1. Run repository readiness checks
const repoReport = await runRepoChecks(".", { network: "testnet" });
console.log(formatText(repoReport));

// 2. Lint issue markdown text
const issueReport = await runIssueLint(issueMarkdown, { title: "Issue Title" });
console.log(`Issue Score: ${issueReport.score}% (Status: ${score(issueReport.results)}%)`);
```

---

## Exit Codes

- **`0`**: Success — all checks passed (or only emitted `warn`/`skipped`), and readiness score meets `--min-score` with zero `fail` results.
- **`1`**: Check Failure — one or more checks returned `fail`, report score is below `--min-score`, or `waveforge init-action` refused to overwrite an existing workflow without `--force`.
- **`2`**: Usage or I/O Error — missing or unknown command, invalid CLI options (`--min-score`, `--min-ttl-ledgers`), unreadable/missing target path, or stdin read failure.

### Inspecting Exit Codes in Shell & CI Scripts

Use `$?` in Bash/POSIX shells to distinguish passing runs, readiness failures, and usage/I/O errors:

```bash
# Exit 0: repository passes all checks (warnings allowed unless --min-score is violated)
waveforge repo . --offline
echo $?
# 0

# Exit 1: score below threshold or at least one failing check
waveforge repo . --offline --min-score=100
echo $?
# 1

# Exit 2: invalid option value, missing argument, or non-existent target path
waveforge repo ./does-not-exist
echo $?
# 2
```

In CI jobs or pre-commit hooks, handle all three codes explicitly:

```bash
#!/usr/bin/env bash
waveforge repo . --offline --min-score=85
status=$?

case "$status" in
  0) echo "WaveForge readiness checks passed." ;;
  1) echo "WaveForge readiness check failed (fix reported issues)." >&2; exit 1 ;;
  2) echo "WaveForge invocation or I/O error (check CLI flags and path)." >&2; exit 2 ;;
esac
```

### Exit Code Edge Cases

- **Missing arguments or unknown commands (`2`)**: Running `waveforge` with no subcommand, an unknown subcommand, or `waveforge issue` without a file path or `-` prints a `Usage error:` message to `stderr` and exits with `2`.
- **Invalid numeric thresholds (`2`)**: Passing a non-numeric `--min-score` (e.g. `--min-score=abc`) or a negative/non-integer `--min-ttl-ledgers` (e.g. `--min-ttl-ledgers=-5` or `1.5`) exits with `2`.
- **Missing or unreadable paths (`2`)**: Pointing `waveforge repo` at a non-existent directory or `waveforge issue` at a missing/unreadable file prints an `I/O error:` to `stderr` and exits with `2`.
- **Offline mode and unreachable RPC (`0` if no other failures)**: When `--offline` is set, when `--network=mainnet` is used without `--rpc-url`, or when the Soroban RPC endpoint times out/fails, `R8` returns `status: "skipped"` instead of `fail`. Skipped checks are excluded from the score denominator and never trigger exit code `1` on their own (see [docs/API.md](docs/API.md#offline-guarantee)).
- **Warnings without failures (`0` vs `1`)**: Checks with `status: "warn"` contribute `0.5` points to the readiness score and exit `0` by default, but exit `1` if the resulting score falls below `--min-score`.
- **`init-action` without `--force` (`1`)**: If `.github/workflows/waveforge.yml` already exists and `--force` is not provided, `waveforge init-action` prints an error and exits with `1`.

---

## Configuration (`.waveforgerc.json`)

Repositories may optionally place a `.waveforgerc.json` file in the root directory to set default options or skip specific optional checks (`R10` secret safety can never be skipped):

```json
{
  "minTtlLedgers": 17280,
  "skip": ["R13"]
}
```

---

## Known Limitations

- **Heuristics, not formal verification**: WaveForge provides automated checks to help maintainers prepare repositories and issues. Passing WaveForge checks does not guarantee smart contract security or acceptance into Stellar Wave; official evaluation remains solely with Stellar Wave organizers.
- **Intra-file Rust analysis (`R11`, `R12`)**: `R12` resolves `require_auth()` calls directly and through intra-file helpers (up to 3 hops, cycle-safe), but does not perform cross-module/cross-crate Rust compiler analysis. If authorization is delegated to another module or macro, `R12` may emit a warning; conversely, `R11` verifies presence of `extend_ttl` calls but does not prove every storage key is bumped on every code path.
- **Mainnet RPC endpoint**: Stellar mainnet has no default unauthenticated public Soroban RPC URL, so `--network=mainnet` requires an explicit `--rpc-url=<url>` (otherwise `R8` returns `skipped`).
- **Scope boundary**: GitHub Action bundling, PR/issue comments, and job summaries are owned by [waveforge-action](https://github.com/Soroban-Clear-Sign-Kit/waveforge-action), not this package.

---

Related repositories: [waveforge-action](https://github.com/Soroban-Clear-Sign-Kit/waveforge-action)
