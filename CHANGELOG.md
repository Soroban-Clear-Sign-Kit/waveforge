# Changelog

All notable changes to `waveforge-stellar` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.4.1] - 2026-12-08

### Added
- **Cross-Module & `macro_rules!` Auth Resolution (`R12`)**: Upgraded `src/repo/r12.ts` with `buildWorkspaceAuthorizedSet()` to index helper functions (bare and module-qualified, e.g. `auth::require_admin`) and `macro_rules!` auth macros (e.g. `ensure_admin!`) across all non-test `.rs` files in the repository with bounded, cycle-safe transitive resolution (up to 5 hops).

## [0.4.0] - 2026-12-07

### Added
- **Intra-File Auth Helper Resolution (`R12`, #24)**: `analyzeRustSource` now indexes helper functions in the same Rust file and resolves transitive `require_auth()` / `require_auth_for_args()` calls (up to 3 hops, cycle-safe).
- **CLI `--min-ttl-ledgers=<N>` Flag (#20)**: Exposed configurable `R8` TTL warning threshold in `waveforge repo` with strict non-negative integer validation.
- **Stellar `futurenet` Preset (`R8`, #25)**: Added default RPC endpoint `https://rpc-futurenet.stellar.org` when `--network=futurenet` is specified.
- **Workspace `soroban-sdk` Version-Skew Detection (`R7`, #21)**: `R7` now warns when workspace crates pin mismatched `soroban-sdk` major versions.
- **SEP-1 `stellar.toml` Validation (`R8`, #22)**: Parses discovered `stellar.toml` files with `smol-toml`, warning on invalid TOML syntax or `NETWORK_PASSPHRASE` mismatches against the target network.
- **Repository Configuration File (`.waveforgerc.json`, #23)**: Supports optional `minTtlLedgers` and `skip` overrides in repository root while strictly enforcing that `R10` (secret safety) can never be skipped.

### Fixed
- **Symlink & Windows Cloud/OneDrive File Discovery**: Added `classifyEntry()` fallback to `fs.stat()` in `src/util/fs.ts` and repo walkers (`R7`, `R9`, `R10`, `R11`, `R12`, `R13`) so files with reparse-point attributes where `Dirent.isFile()` returns `false` are never silently skipped.

## [0.3.0] - 2026-12-05

### Added
- **Deeper On-Chain Soroban Verification (`R8`)**:
  - Verifies backing `LedgerKey.contractCode` Wasm entries on-chain for live Wasm contracts (`verifyWasmCode` option; enabled by default for live RPC) and reports Wasm bytecode size in evidence.
  - Warns when a live contract's remaining TTL (`liveUntilLedgerSeq - latestLedger`) falls below `minTtlLedgers` (default `5000` ledgers) so maintainers extend TTL before archival.
  - Discovers contract IDs in `deployments.json`, `contracts/deployments.json`, `.stellar/deployments.json`, `stellar.toml`, `.well-known/stellar.toml`, and `public/.well-known/stellar.toml` in addition to `README.md` and `docs/*.md`.
  - Updated opt-in live Stellar Testnet integration test (`RUN_INTEGRATION=1`) to default to the deterministic testnet native XLM Stellar Asset Contract (`Asset.native().contractId(Networks.TESTNET)`).
- **Runnable End-to-End Soroban Demo**:
  - Added `examples/soroban-demo/` with a minimal Soroban vault contract (`#[contractimpl]`, `require_auth`, instance/persistent `extend_ttl`), CI workflow, deploy script, `deployments.json`, sample Soroban Wave issue, and `< 5 minute` walkthrough with expected output.
- **Property-Based Fuzz & Failure-Path Tests**:
  - Added `test/fuzz.test.ts` fuzzing `runIssueLint`, `stripRustCommentsAndStrings`, `analyzeRustSource`, `r10Check` secret-masking across all formatters, `r8Check` RPC error/corrupted-StrKey failure paths, and `formatSarif`.
- **Architecture & Contributor Docs**:
  - Added `docs/ARCHITECTURE.md` and documented honest static-analysis and RPC limitations in `README.md`.
  - Authored 6 new contributor-ready seed issues (`docs/seed-issues/10.md`–`15.md`) and refreshed `docs/seed-issues.md`.

### Changed
- **Hardened Rust Static Analysis (`R11` & `R12`)**:
  - Added shared comment- and string-literal-aware Rust scanner (`src/repo/rust-scan.ts`) preserving exact line numbers across `//`, nested `/* ... */`, `"..."`, `r#"..."#`, and char literals.
  - `R11` now skips `test.rs`/`tests/` and `#[cfg(test)]` blocks and reports covered storage tiers (`instance`, `persistent`, `temporary`).
  - `R12` now scopes analysis to `#[contractimpl]` blocks when present, ignores commented-out `require_auth()` calls, and exempts Protocol 22 `__constructor`.
- **Performance & Dependencies**:
  - Lazy-loaded `@stellar/stellar-sdk` in `R8` and `R10` so non-RPC CLI commands (`--help`, `issue`, `init-action`, `--offline`) avoid SDK startup overhead.
  - Removed unused `zod` runtime dependency from `package.json` and `VERSIONS.md`.

### Fixed
- **Windows CLI Clean Exit**: Replaced `process.exit(code)` with `process.exitCode = code` in `src/cli.ts` to avoid libuv `UV_HANDLE_CLOSING` assertion crashes on Windows after live RPC requests.

## [0.2.0] - 2026-11-18

### Added
- **Soroban Protocol 20+ Deep Contract Checks (R11–R13)**:
  - `R11`: Contract Storage TTL Extension (scans Soroban Rust sources for `extend_ttl`, `extend_ttl_instance`, and `extend_instance_ttl` calls).
  - `R12`: Contract State Authorization (statically analyzes state-mutating `pub fn` contract functions to verify `require_auth()` / `require_auth_for_args()` usage).
  - `R13`: Automated Deployment Scripts (detects `scripts/deploy.*`, `package.json` `deploy*` scripts, and `Makefile` `deploy:` targets).
- **SARIF v2.1.0 Export**:
  - Exported `formatSarif(report)` from `waveforge-stellar` and added `--format=sarif` / `--sarif` CLI flags for GitHub Code Scanning integration.
- **Active Scaffolding (`--fix`)**:
  - Added `--fix` (and `--force` override) to `waveforge repo` to scaffold missing `CONTRIBUTING.md`, `SECURITY.md`, and `.github/ISSUE_TEMPLATE/{config,bug,feature}.yml` files.

### Fixed
- **Test Stability**: Isolated multi-format CLI integration tests in `test/cli.test.ts` and raised `vitest.config.ts` `testTimeout` to `45000` ms to eliminate Windows/CI timeout flakiness.

## [0.1.1] - 2026-10-19

### Fixed
- Fixed: the waveforge command was missing from the published package.

## [0.1.0] - 2026-10-18

### Added
- **Repository Readiness Checks (R1–R10)**:
  - `R1`: License specification (detects standard open-source licenses: Apache-2.0, MIT, etc.).
  - `R2`: README documentation (validates Stellar/Soroban references, setup heading, flags placeholders).
  - `R3`: Contributing guidelines (`CONTRIBUTING.md` with test/setup instructions, Stellar Wave alignment, no dollar amounts).
  - `R4`: Security policy (`SECURITY.md` vulnerability reporting instructions).
  - `R5`: Issue template configuration (YAML issue forms in `.github/ISSUE_TEMPLATE/` with blank issues disabled).
  - `R6`: CI workflow automation (validates automated test execution triggered on `pull_request`).
  - `R7`: Soroban contracts & CI (detects `soroban-sdk` crates, verifies `cargo test`, `clippy`, and `stellar contract build`).
  - `R8`: On-chain contract verification (extracts contract IDs from README/docs and checks live ledger existence via RPC; offline-safe).
  - `R9`: Wasm compilation target check (flags deprecated `wasm32-unknown-unknown` references in favor of `wasm32v1-none`).
  - `R10`: Secret key and environment safety (detects committed Stellar secret seeds `S...` with masking, and committed `.env` files).
- **Issue Markdown Linter (I1–I7, S1–S3, F1)**:
  - `I1`: Context and description section or opening paragraph >= 30 words.
  - `I2`: Requirements specification list under Requirements section.
  - `I3`: Acceptance criteria with at least 2 `- [ ]` checklist items.
  - `I4`: Affected file paths or "Files to touch" heading.
  - `I5`: Suggested execution section or numbered steps.
  - `I6`: Complexity estimation (Trivial, Medium, High) with heuristic suggestion.
  - `I7`: Scope limits (< 15 checklist items and < 1,200 words).
  - `S1`: Soroban state change authorization (`require_auth`).
  - `S2`: Soroban contract test requirements.
  - `S3`: Soroban `stellar contract build` or Wasm size check.
  - `F1`: Frontend visual verification (requires screenshots or screen recording).
- **Public Library API**:
  - `runRepoChecks`: Analyzes target repository readiness.
  - `runIssueLint`: Lints issue markdown text.
  - `score`: Computes 0–100 score excluding skipped checks.
  - `formatText`, `formatMarkdown`, `formatJson`: Report formatters.
  - Full TypeScript types: `Status`, `CheckResult`, `Report`, `RepoOptions`, `IssueOptions`.
- **Command Line Interface (`waveforge`)**:
  - `waveforge repo [path] [--network] [--rpc-url] [--offline] [--json] [--markdown] [--min-score]`: Repository readiness evaluation.
  - `waveforge issue <file|-> [--title] [--json] [--markdown] [--min-score]`: Issue markdown linter with stdin pipeline support.
  - `waveforge init-action [--force] [--ref]`: Generates GitHub Actions workflow `.github/workflows/waveforge.yml`.
