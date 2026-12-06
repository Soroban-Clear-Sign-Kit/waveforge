#!/usr/bin/env bash
set -euo pipefail

stellar contract build
stellar contract deploy \
  --wasm target/wasm32v1-none/release/soroban_vault_demo.wasm \
  --network testnet \
  --source "${STELLAR_ACCOUNT:-deployer}"
