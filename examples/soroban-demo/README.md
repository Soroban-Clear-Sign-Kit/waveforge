# Soroban Vault Demo (WaveForge End-to-End Example)

This is a self-contained Stellar / Soroban demo repository designed to demonstrate **WaveForge** evaluating all 13 repository readiness checks (`R1`–`R13`), including live on-chain verification (`R8`) against the Stellar Testnet native XLM Stellar Asset Contract (`CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`), plus Soroban issue linting (`I1`–`I7`, `S1`–`S3`).

## Quickstart (< 5 Minutes)

From the root of the `waveforge` repository:

```bash
# 1. Build waveforge (if running from a local clone)
pnpm install --frozen-lockfile && pnpm build

# 2. Run all 13 readiness checks including live Stellar Testnet RPC verification (R8)
node dist/cli.js repo examples/soroban-demo --network=testnet

# 3. Run offline (R8 deterministically returns SKIP, never PASS)
node dist/cli.js repo examples/soroban-demo --offline

# 4. Export SARIF v2.1.0 for GitHub Code Scanning
node dist/cli.js repo examples/soroban-demo --offline --format=sarif

# 5. Lint the sample Soroban Wave issue draft
node dist/cli.js issue examples/soroban-demo/sample-issue.md
```

## Expected Output (Live Testnet)

Running `node dist/cli.js repo examples/soroban-demo --network=testnet` produces a **100%** readiness report with all 13 checks passing:

```text
WaveForge REPO Report - examples/soroban-demo
Score: 100% | Generated: <ISO-8601 timestamp>

PASS  R1   License Specification - Recognized Apache-2.0 license in LICENSE.
PASS  R2   README Documentation - README.md exists and meets documentation requirements.
PASS  R3   Contributing Guidelines - CONTRIBUTING.md exists with setup and test guidelines and mentions Stellar Wave.
PASS  R4   Security Policy - SECURITY.md exists with vulnerability reporting policy.
PASS  R5   Issue Templates Configuration - Found 1 issue form template(s) and config.yml with blank_issues_enabled: false.
PASS  R6   CI Workflow Automation - Found CI workflow (ci.yml) triggered on pull_request with automated test step.
PASS  R7   Soroban Contracts and CI - Soroban crates verified with cargo test, clippy, stellar contract build, and contract tests.
PASS  R8   On-Chain Contract Verification - All 1 contract ID(s) verified on testnet.
PASS  R9   Wasm Compilation Target - No references to deprecated target 'wasm32-unknown-unknown' found.
PASS  R10  Secret Key and Environment Safety - No committed secret seeds or unpermitted .env files found.
PASS  R11  Contract Storage TTL Extension - Detected Soroban storage TTL extension logic across instance, persistent storage (2 call sites).
PASS  R12  Contract State Authorization - All 2 state-mutating public function(s) enforce require_auth().
PASS  R13  Automated Deployment Scripts - Found 1 automated deployment script/target(s).
```

Running `node dist/cli.js issue examples/soroban-demo/sample-issue.md` produces a **100%** issue report with `I1`–`I7` and `S1`–`S3` passing (`F1` skipped because it is a backend contract issue).

## Deployed Contract Reference

- **Network**: Stellar Testnet
- **Native XLM SAC**: `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`
