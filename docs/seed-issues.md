# WaveForge Seed Issues

This document catalogs well-scoped contributor issues identified from real architectural gaps and feature extensions in `waveforge`. Every issue is authored in accordance with WaveForge issue guidelines and validated with `node dist/cli.js issue`.

## Open & New Contributor Issues (Active Backlog)

| # | Title | Complexity | Points | Status | Labels | File |
|---|---|---|---|---|---|---|
| 01 | Add issue-rule fixtures for real Stellar Wave community issues | Trivial | 100 | Open (`#1`) | `stellar-wave`, `documentation`, `good-first-issue` | [docs/seed-issues/01.md](./seed-issues/01.md) |
| 02 | Standardize diagnostic fix message copy across repository checks | Trivial | 100 | Open (`#2`) | `stellar-wave`, `documentation`, `good-first-issue` | [docs/seed-issues/02.md](./seed-issues/02.md) |
| 03 | Expand README documentation with CLI exit code examples and edge cases | Trivial | 100 | Open (`#3`) | `stellar-wave`, `documentation`, `good-first-issue` | [docs/seed-issues/03.md](./seed-issues/03.md) |
| 09 | Support Go language repositories in repository CI verification | High | 200 | Open (`#9`) | `stellar-wave`, `enhancement`, `complex` | [docs/seed-issues/09.md](./seed-issues/09.md) |
| 10 | Add CLI `--min-ttl-ledgers` flag for configurable R8 TTL warning threshold | Trivial | 100 | Shipped (`v0.4.0`, `#20`) | `stellar-wave`, `enhancement`, `good-first-issue` | [docs/seed-issues/10.md](./seed-issues/10.md) |
| 11 | Detect `soroban-sdk` version skew across Cargo workspace members in R7 | Medium | 150 | Shipped (`v0.4.0`, `#21`) | `stellar-wave`, `enhancement` | [docs/seed-issues/11.md](./seed-issues/11.md) |
| 12 | Validate SEP-1 `stellar.toml` syntax and network passphrase consistency in R8 | Medium | 150 | Shipped (`v0.4.0`, `#22`) | `stellar-wave`, `enhancement` | [docs/seed-issues/12.md](./seed-issues/12.md) |
| 13 | Add `.waveforgerc.json` configuration file for repository check overrides | Medium | 150 | Shipped (`v0.4.0`, `#23`) | `stellar-wave`, `enhancement` | [docs/seed-issues/13.md](./seed-issues/13.md) |
| 14 | Add intra-file helper call resolution for `require_auth` in R12 | High | 200 | Shipped (`v0.4.0`, `#24`) | `stellar-wave`, `enhancement`, `complex` | [docs/seed-issues/14.md](./seed-issues/14.md) |
| 15 | Support Stellar `futurenet` preset in `--network` option for R8 | Trivial | 100 | Shipped (`v0.4.0`, `#25`) | `stellar-wave`, `enhancement`, `good-first-issue` | [docs/seed-issues/15.md](./seed-issues/15.md) |

## Completed Seed Issues (Shipped in `v0.2.0`)

- `#4` (`04.md`): Implement check R13 for automated testnet deployment scripts — Closed
- `#5` (`05.md`): Add SARIF output format support for GitHub code scanning — Closed
- `#6` (`06.md`): Spike check R12 for state-changing authorization analysis — Closed
- `#7` (`07.md`): Add template scaffolding with `--fix` mode for missing community files — Closed
- `#8` (`08.md`): Implement check R11 for Soroban contract instance TTL extension — Closed

## Issue Creation Commands (New Issues 10–15)

Run the following commands using the GitHub CLI (`gh`) to open the 6 new issues on GitHub:

```bash
gh issue create --title "Add CLI --min-ttl-ledgers flag for configurable R8 TTL warning threshold" --body-file docs/seed-issues/10.md --label "stellar-wave,enhancement,good-first-issue"
gh issue create --title "Detect soroban-sdk version skew across Cargo workspace members in R7" --body-file docs/seed-issues/11.md --label "stellar-wave,enhancement"
gh issue create --title "Validate SEP-1 stellar.toml syntax and network passphrase consistency in R8" --body-file docs/seed-issues/12.md --label "stellar-wave,enhancement"
gh issue create --title "Add .waveforgerc.json configuration file for repository check overrides" --body-file docs/seed-issues/13.md --label "stellar-wave,enhancement"
gh issue create --title "Add intra-file helper call resolution for require_auth in R12" --body-file docs/seed-issues/14.md --label "stellar-wave,enhancement,complex"
gh issue create --title "Support Stellar futurenet preset in --network option for R8" --body-file docs/seed-issues/15.md --label "stellar-wave,enhancement,good-first-issue"
```
