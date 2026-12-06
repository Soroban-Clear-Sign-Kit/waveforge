#![no_std]

use soroban_sdk::{contract, contractimpl, Address, Env};

const INSTANCE_LIFETIME_THRESHOLD: u32 = 17_280;
const INSTANCE_BUMP_AMOUNT: u32 = 518_400;

#[contract]
pub struct VaultContract;

#[contractimpl]
impl VaultContract {
    pub fn __constructor(env: Env, admin: Address) {
        env.storage().instance().set(&0u32, &admin);
        env.storage()
            .instance()
            .extend_ttl(INSTANCE_LIFETIME_THRESHOLD, INSTANCE_BUMP_AMOUNT);
    }

    pub fn deposit(env: Env, depositor: Address, amount: i128) {
        depositor.require_auth();
        let current: i128 = env.storage().persistent().get(&depositor).unwrap_or(0);
        let updated = current + amount;
        env.storage().persistent().set(&depositor, &updated);
        env.storage()
            .persistent()
            .extend_ttl(&depositor, INSTANCE_LIFETIME_THRESHOLD, INSTANCE_BUMP_AMOUNT);
    }

    pub fn withdraw(env: Env, depositor: Address, amount: i128) {
        depositor.require_auth();
        let current: i128 = env.storage().persistent().get(&depositor).unwrap_or(0);
        assert!(current >= amount, "insufficient balance");
        env.storage().persistent().set(&depositor, &(current - amount));
    }

    pub fn balance(env: Env, depositor: Address) -> i128 {
        env.storage().persistent().get(&depositor).unwrap_or(0)
    }
}

#[cfg(test)]
mod test {
    use super::*;

    #[test]
    fn test_placeholder_compile_structure() {
        assert_eq!(INSTANCE_LIFETIME_THRESHOLD, 17_280);
    }
}
