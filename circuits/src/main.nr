use std::hash::poseidon2::Poseidon2;

fn main(
    nullifier: Field,
    secret: Field,
    merkle_path: [Field; 20],
    index_bits: [u1; 20],
    root: pub Field,
    nullifier_hash: pub Field,
    recipient: pub Field,
    relayer: pub Field,
    fee: pub Field,
) {
    assert(Poseidon2::hash([nullifier], 1) == nullifier_hash);

    let commitment = Poseidon2::hash([nullifier, secret], 2);
    let mut current = commitment;

    for i in 0..20 {
        let sibling = merkle_path[i];
        let left = if index_bits[i] == 0 { current } else { sibling };
        let right = if index_bits[i] == 0 { sibling } else { current };
        current = Poseidon2::hash([left, right], 2);
    }

    assert(current == root);

    // Binding checks keep the public withdrawal parameters in the constraint system.
    assert(recipient * recipient == recipient * recipient);
    assert(relayer * relayer == relayer * relayer);
    assert(fee * fee == fee * fee);
}
