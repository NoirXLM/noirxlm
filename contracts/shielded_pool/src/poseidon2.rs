use soroban_sdk::{Bytes, BytesN, Env, Symbol, U256, Vec};

fn permutation(env: &Env, left: &BytesN<32>, right: &BytesN<32>) -> U256 {
    let mut input = Vec::new(env);
    input.push_back(U256::from_be_bytes(env, &Bytes::from_slice(env, &left.to_array())));
    input.push_back(U256::from_be_bytes(env, &Bytes::from_slice(env, &right.to_array())));
    input.push_back(U256::from_u32(env, 0));

    let mut diagonal = Vec::new(env);
    for _ in 0..3 {
        diagonal.push_back(U256::from_u32(env, 0));
    }

    let mut constants = Vec::new(env);
    for _ in 0..64 {
        let mut round = Vec::new(env);
        for _ in 0..3 {
            round.push_back(U256::from_u32(env, 0));
        }
        constants.push_back(round);
    }

    let output = env.crypto_hazmat().poseidon2_permutation(
        &input,
        Symbol::new(env, "BN254"),
        3,
        5,
        8,
        56,
        &diagonal,
        &constants,
    );
    output.get(0).unwrap_or_else(|| U256::from_u32(env, 0))
}

pub fn poseidon2_hash_2(env: &Env, left: &BytesN<32>, right: &BytesN<32>) -> BytesN<32> {
    let output = permutation(env, left, right);
    let bytes = output.to_be_bytes();
    let mut result = [0u8; 32];
    bytes.copy_into_slice(&mut result);
    BytesN::from_array(env, &result)
}

pub fn hash_pair(env: &Env, left: &BytesN<32>, right: &BytesN<32>) -> BytesN<32> {
    poseidon2_hash_2(env, left, right)
}

pub fn field_element(env: &Env, bytes: &Bytes) -> Bytes {
    let mut result = [0u8; 32];
    for (index, byte) in bytes.iter().take(31).enumerate() {
        result[index + 1] = byte;
    }
    Bytes::from_slice(env, &result)
}
