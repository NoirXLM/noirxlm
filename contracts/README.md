# Soroban contracts

```bash
cd contracts/shielded_pool
cargo test --features test-mock-verifier
cargo build --release --target wasm32-unknown-unknown
```

The test-mock-verifier feature bypasses cross-contract verification only in unit tests. Release builds must use the real verifier contract.
