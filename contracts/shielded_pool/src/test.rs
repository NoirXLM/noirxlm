#![cfg(test)]

use soroban_sdk::{
    testutils::Address as _,
    token::{Client as TokenClient, StellarAssetClient},
    Address, Bytes, BytesN, Env,
};
use crate::{ShieldedPool, ShieldedPoolClient};

fn setup(env: &Env) -> (Address, Address, Address, Address, Address, ShieldedPoolClient<'_>) {
    let admin = Address::generate(env);
    let token = env.register_stellar_asset_contract_v2(admin.clone()).address();
    let verifier = Address::generate(env);
    let user = Address::generate(env);
    let recipient = Address::generate(env);
    let relayer = Address::generate(env);
    env.mock_all_auths();
    StellarAssetClient::new(env, &token).mint(&user, &1000_i128);
    let contract_id = env.register(ShieldedPool, (admin, verifier, token.clone(), 100_i128));
    let client = ShieldedPoolClient::new(env, &contract_id);
    (token, user, recipient, relayer, contract_id, client)
}

#[test]
fn shield_updates_index_and_root() {
    let env = Env::default();
    let (token, user, _recipient, _relayer, contract_id, client) = setup(&env);
    let commitment = BytesN::from_array(&env, &[7u8; 32]);
    let index = client.shield(&user, &commitment);
    assert_eq!(index, 0);
    assert_eq!(client.get_next_index(), 1);
    assert_eq!(TokenClient::new(&env, &token).balance(&contract_id), 100);
}

#[test]
fn valid_unshield_marks_spent_and_pays_recipient() {
    let env = Env::default();
    let (token, user, recipient, relayer, _contract_id, client) = setup(&env);
    client.shield(&user, &BytesN::from_array(&env, &[1u8; 32]));
    let root = client.get_last_root();
    let nullifier = BytesN::from_array(&env, &[2u8; 32]);
    let proof = Bytes::from_slice(&env, &[3u8; 32]);
    client.unshield(&proof, &root, &nullifier, &recipient, &relayer, &10);
    assert!(client.is_spent(&nullifier));
    assert_eq!(TokenClient::new(&env, &token).balance(&recipient), 90);
    assert_eq!(TokenClient::new(&env, &token).balance(&relayer), 10);
}

#[test]
fn double_spend_is_rejected() {
    let env = Env::default();
    let (_token, user, recipient, relayer, _contract_id, client) = setup(&env);
    client.shield(&user, &BytesN::from_array(&env, &[4u8; 32]));
    let root = client.get_last_root();
    let nullifier = BytesN::from_array(&env, &[5u8; 32]);
    let proof = Bytes::from_slice(&env, &[6u8; 32]);
    client.unshield(&proof, &root, &nullifier, &recipient, &relayer, &0);
    let result = client.try_unshield(&proof, &root, &nullifier, &recipient, &relayer, &0);
    assert!(result.is_err());
}

#[test]
fn unknown_root_is_rejected() {
    let env = Env::default();
    let (_token, _user, recipient, relayer, _contract_id, client) = setup(&env);
    let unknown = BytesN::from_array(&env, &[9u8; 32]);
    let nullifier = BytesN::from_array(&env, &[8u8; 32]);
    let proof = Bytes::from_slice(&env, &[7u8; 32]);
    let result = client.try_unshield(&proof, &unknown, &nullifier, &recipient, &relayer, &0);
    assert!(result.is_err());
}

#[test]
fn fee_is_bounded_and_distributed() {
    let env = Env::default();
    let (token, user, recipient, relayer, _contract_id, client) = setup(&env);
    client.shield(&user, &BytesN::from_array(&env, &[10u8; 32]));
    let root = client.get_last_root();
    let nullifier = BytesN::from_array(&env, &[11u8; 32]);
    let proof = Bytes::from_slice(&env, &[12u8; 32]);
    client.unshield(&proof, &root, &nullifier, &recipient, &relayer, &25);
    assert_eq!(TokenClient::new(&env, &token).balance(&recipient), 75);
    assert_eq!(TokenClient::new(&env, &token).balance(&relayer), 25);
}
