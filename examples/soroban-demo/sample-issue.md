# Add emergency pause toggle to Soroban Vault contract

## Description

Add an admin-controlled emergency pause flag to the Soroban Vault contract so deposits and withdrawals can be temporarily halted if an anomaly is detected during testnet or mainnet operations.

## Requirements and context

- Store a boolean pause flag in instance storage and extend instance TTL whenever toggled.
- Only the configured admin address may authorize calling `set_paused` via `admin.require_auth()`.
- Reject `deposit` and `withdraw` calls while paused, while keeping read-only `balance` queries available.

## Done when

- [ ] `set_paused(env: Env, paused: bool)` implemented with `admin.require_auth()` in `contracts/vault/src/lib.rs`
- [ ] Unit tests covering paused and unpaused paths pass under `cargo test`
- [ ] Contract compiles cleanly with `stellar contract build` and Wasm size check passes

## Files to touch

- `contracts/vault/src/lib.rs`

## Suggested execution

1. Add a `DataKey::Paused` instance storage key and helper getter.
2. Implement `set_paused` guarded by `admin.require_auth()` and update `deposit`/`withdraw`.
3. Add unit tests and verify `cargo test` and `stellar contract build`.

Complexity: Medium
