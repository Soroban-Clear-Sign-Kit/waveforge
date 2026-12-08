---
title: Document testnet Horizon rate-limit retry policy
labels:
  - documentation
  - stellar-wave
  - good-first-issue
wave: stellar-wave-2026
---

# Document testnet Horizon rate-limit retry policy

## Background
Community contributors integrating with Stellar testnet Horizon endpoints frequently hit HTTP 429 rate-limit responses during local development runs. Adding a concise retry guidance section to the repository README helps newcomers configure exponential backoff without failing CI checks.

## Requirements
- Document Horizon HTTP 429 headers (\`X-Ratelimit-Limit\`, \`X-Ratelimit-Remaining\`, \`Retry-After\`).
- Include a short copy-pasteable TypeScript retry snippet in \`docs/horizon-retries.md\`:
  - Exponential backoff starting at 500ms.
  - Maximum of 3 retry attempts.

## Acceptance criteria
- [ ] Retry policy section added to \`docs/horizon-retries.md\` and linked from \`README.md\`
- [ ] Code snippet verified against current \`@stellar/stellar-sdk\` Horizon client docs

## Files to touch
- \`docs/horizon-retries.md\`
- \`README.md\`

## Suggested execution
1. Create \`docs/horizon-retries.md\` with rate-limit header explanations and backoff example.
2. Link the new guide from the troubleshooting section in \`README.md\`.

Complexity: Trivial (100 points)
