#![no_std]

#[cfg(feature = "test-mock-verifier")]
extern crate std;

use soroban_sdk::{
    contract, contractclient, contractimpl, contracttype,
    Address, Bytes, BytesN, Env, FromVal, Map, String, Vec,
};

mod merkle;
mod poseidon2;

pub use poseidon2::poseidon2_hash_2;

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Admin,
    Token,
    Denomination,
    Verifier,
    NextIndex,
    FilledSubtrees,
    Roots,
    CurrentRootIndex,
    Nullifier(BytesN<32>),
}

#[contractclient(name = "VerifierClient")]
pub trait UltraHonkVerifier {
    fn verify_proof(env: Env, public_inputs: Bytes, proof_bytes: Bytes) -> bool;
}

#[contract]
pub struct ShieldedPool;

fn serialize_public_inputs(
    env: &Env,
    root: &BytesN<32>,
    nullifier_hash: &BytesN<32>,
    recipient: &Address,
    relayer: &Address,
    fee: i128,
) -> Bytes {
    let recipient_bytes = recipient.to_string().to_bytes();
    let relayer_bytes = relayer.to_string().to_bytes();

    let mut public_inputs = Bytes::new(env);
    public_inputs.append(&Bytes::from_slice(env, &root.to_array()));
    public_inputs.append(&Bytes::from_slice(env, &nullifier_hash.to_array()));
    public_inputs.append(&poseidon2::field_element(env, &recipient_bytes));
    public_inputs.append(&poseidon2::field_element(env, &relayer_bytes));

    let mut fee_bytes = [0u8; 32];
    let unsigned_fee = fee as u128;
    for i in 0..16 {
        fee_bytes[31 - i] = ((unsigned_fee >> (i * 8)) & 0xff) as u8;
    }
    public_inputs.append(&Bytes::from_slice(env, &fee_bytes));
    public_inputs
}

#[contractimpl]
impl ShieldedPool {
    pub fn __constructor(env: Env, admin: Address, verifier: Address, token: Address, denomination: i128) {
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Verifier, &verifier);
        env.storage().instance().set(&DataKey::Token, &token);
        env.storage().instance().set(&DataKey::Denomination, &denomination);
        env.storage().instance().set(&DataKey::NextIndex, &0u32);
        env.storage().instance().set(&DataKey::CurrentRootIndex, &0u32);

        let zeros = merkle::zero_hashes(&env);
        let root = zeros[20].clone();

        let mut filled: Map<u32, BytesN<32>> = Map::new(&env);
        env.storage().instance().set(&DataKey::FilledSubtrees, &filled);
        let mut roots: Map<u32, BytesN<32>> = Map::new(&env);
        roots.set(0u32, root.clone());
        env.storage().instance().set(&DataKey::Roots, &roots);
    }

    pub fn shield(env: Env, from: Address, commitment: BytesN<32>) -> u32 {
        from.require_auth();
        let denomination: i128 = env.storage().instance().get(&DataKey::Denomination).unwrap();
        let token: Address = env.storage().instance().get(&DataKey::Token).unwrap();
        soroban_sdk::token::Client::new(&env, &token).transfer(&from, &env.current_contract_address(), &denomination);

        let mut next_index: u32 = env.storage().instance().get(&DataKey::NextIndex).unwrap();
        let mut filled: Map<u32, BytesN<32>> = env.storage().instance().get(&DataKey::FilledSubtrees).unwrap_or(Map::new(&env));
        let zeros = merkle::zero_hashes(&env);
        let root = merkle::insert_leaf(&env, &commitment, next_index, &mut filled, &zeros);
        env.storage().instance().set(&DataKey::FilledSubtrees, &filled);

        let mut roots: Map<u32, BytesN<32>> = env.storage().instance().get(&DataKey::Roots).unwrap_or(Map::new(&env));
        let mut root_index: u32 = env.storage().instance().get(&DataKey::CurrentRootIndex).unwrap();
        root_index = (root_index + 1) % 100;
        roots.set(root_index, root);
        env.storage().instance().set(&DataKey::Roots, &roots);
        env.storage().instance().set(&DataKey::CurrentRootIndex, &root_index);

        env.storage().instance().set(&DataKey::NextIndex, &(next_index + 1));
        env.events().publish((String::from_str(&env, "ShieldEvent"),), (commitment, next_index, env.ledger().timestamp()));
        next_index
    }

    pub fn unshield(
        env: Env,
        proof: Bytes,
        root: BytesN<32>,
        nullifier_hash: BytesN<32>,
        recipient: Address,
        relayer: Address,
        fee: i128,
    ) -> bool {
        let denomination: i128 = env.storage().instance().get(&DataKey::Denomination).unwrap();
        assert!(fee >= 0 && fee < denomination, "invalid fee");
        assert!(Self::is_known_root(env.clone(), root.clone()), "unknown root");
        assert!(!Self::is_spent(env.clone(), nullifier_hash.clone()), "nullifier spent");

        let public_inputs = serialize_public_inputs(&env, &root, &nullifier_hash, &recipient, &relayer, fee);

        let verified = if cfg!(feature = "test-mock-verifier") {
            true
        } else {
            let verifier: Address = env.storage().instance().get(&DataKey::Verifier).unwrap();
            VerifierClient::new(&env, &verifier).verify_proof(&public_inputs, &proof)
        };
        assert!(verified, "invalid proof");

        env.storage().persistent().set(&DataKey::Nullifier(nullifier_hash.clone()), &true);
        let token: Address = env.storage().instance().get(&DataKey::Token).unwrap();
        let token_client = soroban_sdk::token::Client::new(&env, &token);
        let payout = denomination - fee;
        token_client.transfer(&env.current_contract_address(), &recipient, &payout);
        if fee > 0 {
            token_client.transfer(&env.current_contract_address(), &relayer, &fee);
        }

        env.events().publish((String::from_str(&env, "UnshieldEvent"),), (recipient, nullifier_hash, relayer, fee));
        true
    }

    pub fn get_last_root(env: Env) -> BytesN<32> {
        let root_index: u32 = env.storage().instance().get(&DataKey::CurrentRootIndex).unwrap_or(0);
        let roots: Map<u32, BytesN<32>> = env.storage().instance().get(&DataKey::Roots).unwrap_or(Map::new(&env));
        roots.get(root_index).unwrap_or(BytesN::from_array(&env, &[0u8; 32]))
    }

    pub fn is_known_root(env: Env, root: BytesN<32>) -> bool {
        let roots: Map<u32, BytesN<32>> = env.storage().instance().get(&DataKey::Roots).unwrap_or(Map::new(&env));
        for i in 0..100u32 {
            if roots.get(i).map_or(false, |stored| stored == root) {
                return true;
            }
        }
        false
    }

    pub fn is_spent(env: Env, nullifier_hash: BytesN<32>) -> bool {
        env.storage().persistent().get(&DataKey::Nullifier(nullifier_hash)).unwrap_or(false)
    }

    pub fn get_next_index(env: Env) -> u32 {
        env.storage().instance().get(&DataKey::NextIndex).unwrap_or(0)
    }
}

#[cfg(test)]
mod test;
