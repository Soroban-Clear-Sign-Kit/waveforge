import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { r12Check } from "../src/repo/r12.js";
import { runRepoChecks } from "../src/repo/index.js";

function withTempRepo(fn: (dir: string) => Promise<void>): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "waveforge-r12-"));
  return fn(dir).finally(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });
}

describe("R12 - Contract State Authorization", () => {
  it("skips when no Soroban crates are found", async () => {
    const result = await r12Check(path.resolve("test/fixtures/repos/good"));
    expect(result.id).toBe("R12");
    expect(result.status).toBe("skipped");
  });

  it("passes when state-mutating public functions enforce require_auth", async () => {
    await withTempRepo(async (dir) => {
      fs.mkdirSync(path.join(dir, "src"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, "Cargo.toml"),
        '[package]\nname = "vault"\nversion = "0.1.0"\n\n[dependencies]\nsoroban-sdk = "22.0.0"\n',
      );
      fs.writeFileSync(
        path.join(dir, "src", "lib.rs"),
        [
          "pub fn deposit(env: Env, user: Address, amount: i128) {",
          "    user.require_auth();",
          "    env.storage().persistent().set(&user, &amount);",
          "}",
          "",
          "pub fn balance(env: Env, user: Address) -> i128 {",
          "    env.storage().persistent().get(&user).unwrap_or(0)",
          "}",
        ].join("\n"),
      );

      const result = await r12Check(dir, { sorobanCratesFound: true });
      expect(result.id).toBe("R12");
      expect(result.status).toBe("pass");
      expect(result.evidence).toHaveLength(1);
      expect(result.evidence?.[0]).toContain("src/lib.rs:1: pub fn deposit");
    });
  });

  it("warns when a state-mutating public function lacks require_auth", async () => {
    await withTempRepo(async (dir) => {
      fs.mkdirSync(path.join(dir, "contracts", "pool", "src"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, "contracts", "pool", "Cargo.toml"),
        '[package]\nname = "pool"\nversion = "0.1.0"\n\n[dependencies]\nsoroban-sdk = "22.0.0"\n',
      );
      fs.writeFileSync(
        path.join(dir, "contracts", "pool", "src", "lib.rs"),
        [
          "pub fn unsafe_set(env: Env, val: u32) {",
          "    env.storage().instance().set(&KEY, &val);",
          "}",
          "",
          "#[cfg(test)]",
          "mod test {",
          "    pub fn helper_set(env: Env) {",
          "        env.storage().instance().set(&KEY, &1);",
          "    }",
          "}",
        ].join("\n"),
      );

      const result = await r12Check(dir);
      expect(result.id).toBe("R12");
      expect(result.status).toBe("warn");
      expect(result.evidence).toHaveLength(1);
      expect(result.evidence?.[0]).toContain("contracts/pool/src/lib.rs:1: pub fn unsafe_set");
    });
  });

  it("handles braces in strings/comments, ignores commented require_auth, and scopes to #[contractimpl]", async () => {
    await withTempRepo(async (dir) => {
      fs.mkdirSync(path.join(dir, "src"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, "Cargo.toml"),
        '[package]\nname = "vault"\nversion = "0.1.0"\n\n[dependencies]\nsoroban-sdk = "22.0.0"\n',
      );
      fs.writeFileSync(
        path.join(dir, "src", "lib.rs"),
        [
          "use soroban_sdk::{contract, contractimpl, Address, Env};",
          "",
          "#[contract]",
          "pub struct Vault;",
          "",
          "// Internal helper outside #[contractimpl] should not be flagged",
          "pub fn internal_write(env: &Env, k: &u32, v: &u32) {",
          "    env.storage().instance().set(k, v);",
          "}",
          "",
          "#[contractimpl]",
          "impl Vault {",
          "    pub fn __constructor(env: Env, admin: Address) {",
          "        env.storage().instance().set(&0u32, &admin);",
          "    }",
          "",
          "    pub fn safe_with_braces(env: Env, user: Address) {",
          '        let _msg = "brace } in string { and }";',
          "        let _ch = '}';",
          "        /* nested /* comment } */ still comment */",
          "        user.require_auth();",
          "        env.storage().persistent().set(&user, &1u32);",
          "    }",
          "",
          "    pub fn commented_auth_only(env: Env, user: Address) {",
          "        // user.require_auth();",
          "        env.storage().persistent().set(&user, &2u32);",
          "    }",
          "}",
        ].join("\n"),
      );

      const result = await r12Check(dir, { sorobanCratesFound: true });
      expect(result.status).toBe("warn");
      expect(result.evidence).toHaveLength(1);
      expect(result.evidence?.[0]).toContain("pub fn commented_auth_only");
    });
  });

  it("resolves intra-file direct, transitive, and cyclic require_auth helpers (#24)", async () => {
    await withTempRepo(async (dir) => {
      fs.mkdirSync(path.join(dir, "src"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, "Cargo.toml"),
        '[package]\nname = "vault"\nversion = "0.1.0"\n\n[dependencies]\nsoroban-sdk = "22.0.0"\n',
      );
      fs.writeFileSync(
        path.join(dir, "src", "lib.rs"),
        [
          "fn require_admin(env: &Env) {",
          "    let admin: Address = env.storage().instance().get(&0u32).unwrap();",
          "    admin.require_auth();",
          "}",
          "fn ensure_governance(env: &Env) {",
          "    require_admin(env);",
          "}",
          "fn cyclic_a(env: &Env) { cyclic_b(env); }",
          "fn cyclic_b(env: &Env) { cyclic_a(env); }",
          "",
          "#[contractimpl]",
          "impl Vault {",
          "    pub fn set_fee(env: Env, fee: u32) {",
          "        require_admin(&env);",
          "        env.storage().instance().set(&1u32, &fee);",
          "    }",
          "    pub fn set_cap(env: Env, cap: u32) {",
          "        ensure_governance(&env);",
          "        env.storage().instance().set(&2u32, &cap);",
          "    }",
          "    pub fn unsafe_cyclic(env: Env, x: u32) {",
          "        cyclic_a(&env);",
          "        env.storage().instance().set(&3u32, &x);",
          "    }",
          "}",
        ].join("\n"),
      );

      const result = await r12Check(dir, { sorobanCratesFound: true });
      expect(result.status).toBe("warn");
      expect(result.evidence).toHaveLength(1);
      expect(result.evidence?.[0]).toContain("pub fn unsafe_cyclic");
    });
  });

  it("resolves cross-module helpers and macro_rules! auth macros across workspace files", async () => {
    await withTempRepo(async (dir) => {
      fs.mkdirSync(path.join(dir, "src"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, "Cargo.toml"),
        '[package]\nname = "vault"\nversion = "0.1.0"\n\n[dependencies]\nsoroban-sdk = "22.0.0"\n',
      );
      fs.writeFileSync(
        path.join(dir, "src", "auth.rs"),
        [
          "use soroban_sdk::{Address, Env};",
          "pub fn require_admin(env: &Env) {",
          "    let admin: Address = env.storage().instance().get(&0u32).unwrap();",
          "    admin.require_auth();",
          "}",
        ].join("\n"),
      );
      fs.writeFileSync(
        path.join(dir, "src", "macros.rs"),
        [
          "#[macro_export]",
          "macro_rules! ensure_admin {",
          "    ($env:expr) => {",
          "        crate::auth::require_admin($env);",
          "    };",
          "}",
        ].join("\n"),
      );
      fs.writeFileSync(
        path.join(dir, "src", "lib.rs"),
        [
          "mod auth;",
          "mod macros;",
          "#[contractimpl]",
          "impl Vault {",
          "    pub fn set_fee(env: Env, fee: u32) {",
          "        auth::require_admin(&env);",
          "        env.storage().instance().set(&1u32, &fee);",
          "    }",
          "    pub fn pause(env: Env, paused: bool) {",
          "        ensure_admin!(&env);",
          "        env.storage().instance().set(&2u32, &paused);",
          "    }",
          "    pub fn unprotected(env: Env, val: u32) {",
          "        env.storage().instance().set(&3u32, &val);",
          "    }",
          "}",
        ].join("\n"),
      );

      const result = await r12Check(dir, { sorobanCratesFound: true });
      expect(result.status).toBe("warn");
      expect(result.evidence).toHaveLength(1);
      expect(result.evidence?.[0]).toContain("pub fn unprotected");
    });
  });

  it("integrates into runRepoChecks and evaluates R12", async () => {
    const report = await runRepoChecks(path.resolve("test/fixtures/repos/soroban-good"), {
      offline: true,
    });
    const r12 = report.results.find((r) => r.id === "R12");
    expect(r12).toBeDefined();
    expect(["pass", "warn"]).toContain(r12?.status);
  });
});

