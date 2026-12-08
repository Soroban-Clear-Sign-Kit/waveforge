import { promises as fs } from "node:fs";
import path from "node:path";
import { parse as parseToml } from "smol-toml";
import type { xdr as XdrTypes } from "@stellar/stellar-sdk";
import type { CheckResult } from "../report.js";
import { dirExists, fileExists, readTextFile } from "../util/fs.js";
import { r7Check } from "./r7.js";

/** Default minimum remaining TTL ledgers (~7 hours at ~5s/ledger) before warning about upcoming archival. */
export const DEFAULT_MIN_TTL_LEDGERS = 5000;

const NETWORK_RPC_DEFAULTS: Record<string, string> = {
  testnet: "https://soroban-testnet.stellar.org",
  futurenet: "https://rpc-futurenet.stellar.org",
};

const NETWORK_PASSPHRASES: Record<string, string> = {
  testnet: "Test SDF Network ; September 2015",
  mainnet: "Public Global Stellar Network ; September 2015",
  futurenet: "Test SDF Future Network ; October 2022",
};

const STELLAR_TOML_PATHS = [
  "stellar.toml",
  path.join(".well-known", "stellar.toml"),
  path.join("public", ".well-known", "stellar.toml"),
];

async function validateStellarTomlFiles(root: string, network: string): Promise<string[]> {
  const warnings: string[] = [];
  const expectedPassphrase = NETWORK_PASSPHRASES[network];

  for (const rel of STELLAR_TOML_PATHS) {
    const fullPath = path.join(root, rel);
    if (!(await fileExists(fullPath))) continue;
    const content = await readTextFile(fullPath);
    if (content === null) continue;
    const normRel = rel.replace(/\\/g, "/");

    try {
      const parsed = parseToml(content) as Record<string, unknown>;
      const passphrase = parsed["NETWORK_PASSPHRASE"];
      if (typeof passphrase === "string" && expectedPassphrase && passphrase.trim() !== expectedPassphrase) {
        warnings.push(
          `${normRel}: NETWORK_PASSPHRASE '${passphrase.trim()}' does not match target network '${network}' (expected '${expectedPassphrase}')`,
        );
      }
    } catch (err) {
      warnings.push(
        `${normRel}: invalid TOML syntax (${err instanceof Error ? err.message : String(err)})`,
      );
    }
  }

  return warnings;
}

export interface RpcClientLike {
  getLedgerEntries(...keys: XdrTypes.LedgerKey[]): Promise<{
    latestLedger: number;
    entries: Array<{
      key: XdrTypes.LedgerKey;
      val: XdrTypes.LedgerEntryData;
      liveUntilLedgerSeq?: number;
      lastModifiedLedgerSeq?: number;
    }>;
  }>;
}

export interface R8CheckOptions {
  offline?: boolean;
  network?: string;
  rpcUrl?: string;
  rpc?: RpcClientLike;
  sorobanCratesFound?: boolean;
  /** Warn if a live contract's remaining TTL (liveUntilLedgerSeq - latestLedger) is below this threshold. */
  minTtlLedgers?: number;
  /** Verify backing LedgerKey.contractCode Wasm entries on-chain (defaults to true for live RPC, false for injected mock RPC). */
  verifyWasmCode?: boolean;
}

export interface CandidateContractId {
  id: string;
  file: string;
  line: number;
}

const MANIFEST_CANDIDATES = [
  "deployments.json",
  path.join("contracts", "deployments.json"),
  path.join(".stellar", "deployments.json"),
  "stellar.toml",
  path.join(".well-known", "stellar.toml"),
  path.join("public", ".well-known", "stellar.toml"),
];

export async function findCandidateContractIds(root: string): Promise<CandidateContractId[]> {
  const candidates: CandidateContractId[] = [];
  const filesToScan: string[] = [];

  const readmePath = path.join(root, "README.md");
  if (await fileExists(readmePath)) {
    filesToScan.push(readmePath);
  }

  const docsDir = path.join(root, "docs");
  if (await dirExists(docsDir)) {
    try {
      const entries = await fs.readdir(docsDir);
      for (const entry of entries) {
        if (entry.endsWith(".md")) {
          filesToScan.push(path.join(docsDir, entry));
        }
      }
    } catch {
      // ignore unreadable docs directory
    }
  }

  for (const relManifest of MANIFEST_CANDIDATES) {
    const manifestPath = path.join(root, relManifest);
    if (await fileExists(manifestPath)) {
      filesToScan.push(manifestPath);
    }
  }

  const regex = /\bC[A-Z2-7]{55}\b/g;

  for (const filePath of filesToScan) {
    const content = await readTextFile(filePath);
    if (!content) continue;
    const relFile = path.relative(root, filePath).replace(/\\/g, "/");
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const lineText = lines[i]!;
      regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(lineText)) !== null) {
        candidates.push({
          id: match[0],
          file: relFile,
          line: i + 1,
        });
      }
    }
  }

  return candidates;
}

export async function r8Check(root = ".", options: R8CheckOptions = {}): Promise<CheckResult> {
  const network = options.network ?? "testnet";
  const stellarTomlWarnings = await validateStellarTomlFiles(root, network);
  const candidates = await findCandidateContractIds(root);

  // Handle case with no candidate IDs found before loading @stellar/stellar-sdk
  if (candidates.length === 0) {
    if (stellarTomlWarnings.length > 0) {
      return {
        id: "R8",
        title: "On-Chain Contract Verification",
        status: "warn",
        message: `SEP-1 stellar.toml validation warning (${stellarTomlWarnings.length} issue(s)).`,
        evidence: stellarTomlWarnings,
        fix: "Update stellar.toml to fix TOML syntax and match NETWORK_PASSPHRASE to the target Stellar network.",
      };
    }

    let sorobanFound = options.sorobanCratesFound;
    if (sorobanFound === undefined) {
      const r7Result = await r7Check(root);
      sorobanFound = r7Result.status !== "skipped";
    }

    if (sorobanFound) {
      return {
        id: "R8",
        title: "On-Chain Contract Verification",
        status: "warn",
        message: "No contract IDs found in README.md, docs/*.md, or deployment manifests despite Soroban crates present.",
        fix: "Document deployed contract IDs in README.md, docs/, deployments.json, or stellar.toml.",
      };
    }

    return {
      id: "R8",
      title: "On-Chain Contract Verification",
      status: "skipped",
      message: "No contract IDs found in README.md, docs/*.md, or deployment manifests.",
      fix: "Add deployed contract IDs to README.md or docs/ once deployed.",
    };
  }

  // Lazy-load @stellar/stellar-sdk only when candidate contract IDs exist
  const { Contract, StrKey, rpc, xdr } = await import("@stellar/stellar-sdk");

  // Group candidates into valid and invalid StrKey
  const invalidCandidates: CandidateContractId[] = [];
  const validIdsMap = new Map<string, CandidateContractId[]>();

  for (const candidate of candidates) {
    if (!StrKey.isValidContract(candidate.id)) {
      invalidCandidates.push(candidate);
    } else {
      const existing = validIdsMap.get(candidate.id) ?? [];
      existing.push(candidate);
      validIdsMap.set(candidate.id, existing);
    }
  }

  // If there are only invalid StrKey candidates
  if (validIdsMap.size === 0 && invalidCandidates.length > 0) {
    return {
      id: "R8",
      title: "On-Chain Contract Verification",
      status: "warn",
      message: `Invalid contract ID StrKey checksum found: ${invalidCandidates.map((c) => `${c.id} (${c.file}:${c.line})`).join(", ")}.`,
      evidence: invalidCandidates.map((c) => `Invalid StrKey: ${c.id} at ${c.file}:${c.line}`),
      fix: "Replace invalid contract IDs in README.md, docs/*.md, and manifests with valid StrKey-encoded Soroban addresses (C...).",
    };
  }

  // Offline check
  if (options.offline) {
    return {
      id: "R8",
      title: "On-Chain Contract Verification",
      status: "skipped",
      message: "On-chain contract verification skipped in offline mode.",
      fix: "Run without --offline to verify contract IDs on-chain.",
    };
  }

  // Mainnet requires explicit --rpc-url
  if (network === "mainnet" && !options.rpcUrl && !options.rpc) {
    return {
      id: "R8",
      title: "On-Chain Contract Verification",
      status: "skipped",
      message: "Mainnet requires --rpc-url (no default mainnet URL).",
      evidence: ["Stellar mainnet has no default public RPC endpoint. Specify --rpc-url <url>."],
      fix: "Configure an explicit Soroban RPC URL via --rpc-url <url> when targeting mainnet.",
    };
  }

  const rpcUrl = options.rpcUrl ?? NETWORK_RPC_DEFAULTS[network];
  if (!rpcUrl && !options.rpc) {
    return {
      id: "R8",
      title: "On-Chain Contract Verification",
      status: "skipped",
      message: `No RPC URL configured for network '${network}'.`,
      fix: "Configure an RPC endpoint via --rpc-url <url>.",
    };
  }

  // Build contract instance ledger keys
  const validIds = Array.from(validIdsMap.keys());
  const keyMap = new Map<string, XdrTypes.LedgerKey>();
  const keys: XdrTypes.LedgerKey[] = [];

  for (const id of validIds) {
    const contract = new Contract(id);
    const key = xdr.LedgerKey.contractData(
      new xdr.LedgerKeyContractData({
        contract: contract.address().toScAddress(),
        key: xdr.ScVal.scvLedgerKeyContractInstance(),
        durability: xdr.ContractDataDurability.persistent,
      }),
    );
    keyMap.set(id, key);
    keys.push(key);
  }

  const rpcClient: RpcClientLike =
    options.rpc ?? new rpc.Server(rpcUrl!, { timeout: 10000, allowHttp: true });

  // Call getLedgerEntries in one batch with 10s timeout
  let response: Awaited<ReturnType<RpcClientLike["getLedgerEntries"]>>;

  try {
    response = await rpcClient.getLedgerEntries(...keys);
  } catch (err) {
    return {
      id: "R8",
      title: "On-Chain Contract Verification",
      status: "skipped",
      message: `On-chain verification skipped due to RPC failure: ${err instanceof Error ? err.message : String(err)}`,
      evidence: [err instanceof Error ? err.message : String(err)],
      fix: "Verify RPC network connectivity and endpoint status, or rerun with --offline.",
    };
  }

  const minTtlLedgers = options.minTtlLedgers ?? DEFAULT_MIN_TTL_LEDGERS;
  const shouldVerifyWasmCode = options.verifyWasmCode ?? !options.rpc;

  const notFoundIds: string[] = [];
  const archivedIds: string[] = [];
  const lowTtlIds: string[] = [];
  const verifiedIds: string[] = [];
  const evidence: string[] = [];
  const wasmHashByContract = new Map<string, { hex: string; bytes: Uint8Array }>();

  for (const id of validIds) {
    const targetKeyXdr = keyMap.get(id)!.toXdr("base64");
    const entry = response.entries?.find((e) => e.key.toXdr("base64") === targetKeyXdr);

    if (!entry) {
      notFoundIds.push(id);
      evidence.push(`${id}: not found on ${network}`);
    } else if (
      entry.liveUntilLedgerSeq !== undefined &&
      (entry.liveUntilLedgerSeq < response.latestLedger || entry.liveUntilLedgerSeq === 0)
    ) {
      archivedIds.push(id);
      evidence.push(
        `${id}: archived (liveUntilLedgerSeq: ${entry.liveUntilLedgerSeq} < latestLedger: ${response.latestLedger})`,
      );
    } else {
      let evidenceStr = "exists";
      try {
        const contractDataEntry = entry.val.value as XdrTypes.ContractDataEntry;
        const scv = contractDataEntry.val;
        if (scv.type === "scvContractInstance") {
          const instance = scv.value as XdrTypes.ScContractInstance;
          const exec = instance.executable;
          if (exec.type === "contractExecutableWasm") {
            const hashBytes = exec.wasmHash.value;
            const hex = Buffer.from(hashBytes).toString("hex");
            evidenceStr = `Wasm hash ${hex}`;
            wasmHashByContract.set(id, { hex, bytes: hashBytes });
          } else if (exec.type === "contractExecutableStellarAsset") {
            evidenceStr = "Stellar Asset Contract";
          } else if (exec.type === "contractExecutableExternalRef") {
            evidenceStr = "External executable reference";
          }
        }
      } catch {
        evidenceStr = "Contract instance verified";
      }

      if (entry.liveUntilLedgerSeq !== undefined) {
        const remaining = entry.liveUntilLedgerSeq - response.latestLedger;
        if (remaining < minTtlLedgers) {
          lowTtlIds.push(id);
          evidence.push(
            `${id}: ${evidenceStr} (TTL expiring soon: ${remaining} ledgers remaining, threshold ${minTtlLedgers})`,
          );
          continue;
        }
        evidenceStr = `${evidenceStr} (TTL: ${remaining} ledgers)`;
      }

      verifiedIds.push(id);
      evidence.push(`${id}: ${evidenceStr}`);
    }
  }

  // Optionally verify backing LedgerKey.contractCode entries for live Wasm contracts
  const missingWasmIds: string[] = [];
  if (shouldVerifyWasmCode && wasmHashByContract.size > 0) {
    const uniqueHashes = new Map<string, { bytes: Uint8Array; key: XdrTypes.LedgerKey }>();
    for (const { hex, bytes } of wasmHashByContract.values()) {
      if (!uniqueHashes.has(hex)) {
        const key = xdr.LedgerKey.contractCode(
          new xdr.LedgerKeyContractCode({ hash: bytes }),
        );
        uniqueHashes.set(hex, { bytes, key });
      }
    }

    try {
      const codeResponse = await rpcClient.getLedgerEntries(
        ...Array.from(uniqueHashes.values()).map((u) => u.key),
      );
      for (const [contractId, { hex }] of wasmHashByContract.entries()) {
        const keyXdr = uniqueHashes.get(hex)!.key.toXdr("base64");
        const codeEntry = codeResponse.entries?.find((e) => e.key.toXdr("base64") === keyXdr);
        if (!codeEntry) {
          missingWasmIds.push(contractId);
          evidence.push(`${contractId}: backing Wasm code ${hex} not found on ${network}`);
        } else if (
          codeEntry.liveUntilLedgerSeq !== undefined &&
          (codeEntry.liveUntilLedgerSeq < codeResponse.latestLedger || codeEntry.liveUntilLedgerSeq === 0)
        ) {
          archivedIds.push(contractId);
          evidence.push(
            `${contractId}: backing Wasm code ${hex} archived (liveUntilLedgerSeq: ${codeEntry.liveUntilLedgerSeq} < latestLedger: ${codeResponse.latestLedger})`,
          );
        } else {
          try {
            const codeData = codeEntry.val.value as XdrTypes.ContractCodeEntry;
            const sizeBytes = codeData.code?.length;
            if (typeof sizeBytes === "number") {
              evidence.push(`${contractId}: Wasm code verified (${sizeBytes} bytes)`);
            }
          } catch {
            // ignore optional size extraction failure
          }
        }
      }
    } catch {
      // Do not fail instance verification if optional Wasm code lookup errors
    }
  }

  if (invalidCandidates.length > 0) {
    for (const c of invalidCandidates) {
      evidence.push(`Invalid StrKey: ${c.id} (${c.file}:${c.line})`);
    }
  }

  if (notFoundIds.length > 0) {
    return {
      id: "R8",
      title: "On-Chain Contract Verification",
      status: "fail",
      message: `${notFoundIds.length} contract ID(s) not found on ${network}.`,
      evidence,
      fix: "Deploy contracts to the target network or update contract IDs in README.md and docs.",
    };
  }

  if (archivedIds.length > 0) {
    return {
      id: "R8",
      title: "On-Chain Contract Verification",
      status: "warn",
      message: `${archivedIds.length} contract ID(s) archived on ${network}.`,
      evidence,
      fix: "Restore archived contract instances or Wasm code with a restore transaction or bump contract TTL.",
    };
  }

  if (missingWasmIds.length > 0) {
    return {
      id: "R8",
      title: "On-Chain Contract Verification",
      status: "warn",
      message: `${missingWasmIds.length} contract(s) missing live backing Wasm code entry on ${network}.`,
      evidence,
      fix: "Restore or re-upload the contract Wasm bytecode on the target Stellar network.",
    };
  }

  if (lowTtlIds.length > 0) {
    return {
      id: "R8",
      title: "On-Chain Contract Verification",
      status: "warn",
      message: `${lowTtlIds.length} contract ID(s) have critically low TTL (< ${minTtlLedgers} ledgers) on ${network}.`,
      evidence,
      fix: "Extend contract instance TTL via 'stellar contract extend' or env.storage().instance().extend_ttl(...) before archival.",
    };
  }

  if (invalidCandidates.length > 0) {
    return {
      id: "R8",
      title: "On-Chain Contract Verification",
      status: "warn",
      message: `Found ${invalidCandidates.length} invalid contract ID StrKey(s).`,
      evidence,
      fix: "Replace invalid StrKey contract IDs in README.md and docs/*.md with valid contract addresses.",
    };
  }

  if (stellarTomlWarnings.length > 0) {
    evidence.push(...stellarTomlWarnings);
    return {
      id: "R8",
      title: "On-Chain Contract Verification",
      status: "warn",
      message: `SEP-1 stellar.toml validation warning (${stellarTomlWarnings.length} issue(s)).`,
      evidence,
      fix: "Update stellar.toml to fix TOML syntax and match NETWORK_PASSPHRASE to the target Stellar network.",
    };
  }

  return {
    id: "R8",
    title: "On-Chain Contract Verification",
    status: "pass",
    message: `All ${verifiedIds.length} contract ID(s) verified on ${network}.`,
    evidence,
  };
}

r8Check.id = "R8";
r8Check.title = "On-Chain Contract Verification";
r8Check.run = (root = ".", options: R8CheckOptions = {}) => r8Check(root, options);

export { r8Check as checkR8 };
