# Add SEP-41 escrow time-lock withdrawal guard

## Context
Stellar Wave contributors building payment escrows on Soroban need deterministic time-lock enforcement so beneficiaries can only withdraw funds after the configured ledger timestamp has elapsed. Currently the vault contract lacks an explicit time-lock check before releasing escrowed tokens, which risks premature withdrawals.

## Requirements
- Enforce ledger timestamp validation inside \`contracts/escrow/src/lib.rs\`:
  - Reject withdrawals when \`env.ledger().timestamp() < escrow.unlock_time\`.
  - Emit a structured \`WithdrawEvent\` containing beneficiary address and amount.
- Authorization checks:
  - Call \`beneficiary.require_auth()\` before mutating escrow balance state.
- Build and verification:
  - Ensure \`cargo test\` covers before-unlock failure, after-unlock success, and unauthorized caller rejection.
  - Verify \`stellar contract build\` produces a valid Wasm artifact within size limits.

## Done when
- [ ] Time-lock guard implemented in \`contracts/escrow/src/lib.rs\` with \`require_auth\` verification
- [ ] Unit tests in \`contracts/escrow/src/test.rs\` pass under \`cargo test\`
- [ ] Contract compiles cleanly with \`stellar contract build\` and passes Wasm size check

## Files to touch
- \`contracts/escrow/src/lib.rs\`
- \`contracts/escrow/src/test.rs\`

## Suggested execution
1. Add \`unlock_time: u64\` field to the \`EscrowEntry\` contract storage struct.
2. Guard \`withdraw\` with \`beneficiary.require_auth()\` and ledger timestamp comparison.
3. Add unit tests for premature withdrawal, valid withdrawal, and unauthorized caller cases.
4. Run \`cargo test\` and \`stellar contract build\`.

## Complexity
Complexity: High (200 points)
