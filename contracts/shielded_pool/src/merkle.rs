use soroban_sdk::{BytesN, Env, Map};

use crate::poseidon2::poseidon2_hash_2;

pub fn zero_hashes(env: &Env) -> [BytesN<32>; 21] {
    let mut zeros: [BytesN<32>; 21] = core::array::from_fn(|_| BytesN::from_array(env, &[0u8; 32]));
    for level in 1..=20 {
        zeros[level] = poseidon2_hash_2(env, &zeros[level - 1], &zeros[level - 1]);
    }
    zeros
}

pub fn insert_leaf(
    env: &Env,
    leaf: &BytesN<32>,
    next_index: u32,
    filled: &mut Map<u32, BytesN<32>>,
    zeros: &[BytesN<32>; 21],
) -> BytesN<32> {
    let mut current = leaf.clone();
    let mut index = next_index;

    for level_index in 0..20usize {
        let level = level_index as u32;
        if (index & 1) == 1 {
            let left = filled.get(level).unwrap_or_else(|| zeros[level_index].clone());
            current = poseidon2_hash_2(env, &left, &current);
        } else {
            filled.set(level, current.clone());
            current = poseidon2_hash_2(env, &current, &zeros[level_index]);
        }
        index >>= 1;
    }

    current
}
