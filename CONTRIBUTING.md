# Contributing to NoirXLM

Contributions are welcome when they improve correctness, readability, test coverage, documentation, or operational safety. Cryptographic and protocol changes require exceptional care because a small encoding difference can create an incompatible or insecure system.

## Before You Start

For substantial work, open an issue or start a focused discussion describing:

- The component affected
- The protocol or ABI behavior being changed
- Compatibility consequences
- Test evidence or a review plan
- Any trusted setup, verifier, or deployment impact

## Development Setup

```bash
cp .env.example .env
npm install
npm install --prefix relayer
npm install --prefix frontend
rustup target add wasm32-unknown-unknown
```

Do not commit populated environment files or private keys.

## Repository Conventions

- Keep Noir, Rust/Soroban, and TypeScript implementations parameter-identical.
- Use depth `20` for Merkle trees.
- Use BN254 Poseidon2 width `3` for 2-to-1 commitments and width `2` for nullifiers.
- Use S-box degree `5`, `RF = 8`, and `RP = 56`.
- Use `0` for a left Merkle child and `1` for a right child.
- Keep public input serialization big-endian and field-element-safe.
- Prefer focused changes to broad refactors.
- Never add placeholder cryptographic constants as though they were final parameters.

## Working by Component

### Noir circuits

Work under `circuits/`.

Required checks:

```bash
cd circuits
nargo compile
nargo execute
bb write_vk -b ./target/noirxlm.json -o ./target/vk
```

When changing private inputs, public inputs, Merkle indexing, or hash calls, update:

- `src/main.nr`
- `Prover.toml`
- Frontend witness construction
- Relayer public-input construction
- Contract public-input encoding
- Contract or integration tests

### Soroban contracts

Work under `contracts/shielded_pool/`.

```bash
cd contracts/shielded_pool
cargo test --features test-mock-verifier
cargo build --release --target wasm32-unknown-unknown
cargo fmt --check
cargo clippy --all-targets --features test-mock-verifier
```

Required coverage for contract changes:

- Shield balance and index behavior
- Known and unknown roots
- Valid proof behavior with the mock feature
- Double-spend rejection
- Fee bounds and token distribution
- Persistent storage and ring-buffer behavior
- Cross-contract verifier return handling

The `test-mock-verifier` feature must never be enabled in release or deployment builds.

### Relayer

Work under `relayer/`.

```bash
cd relayer
npm run build
npm run dev
```

API changes must include:

- Request and response validation
- RPC simulation behavior
- Error handling that does not leak secrets
- Merkle proof and root consistency tests
- Transaction timeout and submission status handling

### Frontend

Work under `frontend/`.

```bash
cd frontend
npm run build
npm run dev
```

UI and worker changes must handle:

- Missing or stale circuit artifacts
- Invalid secret notes
- Invalid `G...` recipient addresses
- Loading and proof-stage progress
- Freighter rejection and missing-wallet states
- Relay simulation or submission failures

Do not expose private inputs in URL parameters, logs, analytics, or browser storage.

## Adding Poseidon2 Test Vectors

Cryptographic parameter changes require fixed vectors for all three implementations:

1. Add the exact input encoding and expected field elements.
2. Add a Noir test or Noir execution example.
3. Add a Rust Soroban unit test.
4. Add a TypeScript test.
5. Confirm `[1, 2]` and `[1]` agree across implementations before any wider changes.

A hash implementation is not complete because it produces a plausible output. Its constants, state width, capacity, endianness, and field reduction must be proven against known vectors.

## Pull Request Checklist

Before submitting:

- [ ] One issue or focused behavior is addressed.
- [ ] Code follows the surrounding workspace conventions.
- [ ] No secrets or generated private keys are included.
- [ ] New public inputs are mirrored across Noir, Rust, relayer, and frontend.
- [ ] Contract tests cover success and rejection paths.
- [ ] Relayer and frontend builds pass.
- [ ] Documentation and environment examples are updated.
- [ ] Cryptographic changes include cross-implementation test vectors.
- [ ] Deployment behavior is not changed by test-only features.

## Validation Commands

```bash
./build.sh
```

Equivalent package checks:

```bash
cargo test --manifest-path contracts/shielded_pool/Cargo.toml --features test-mock-verifier
npm run build --prefix relayer
npm run build --prefix frontend
```

If a Noir or Barretenberg tool is unavailable, state that limitation explicitly and do not claim proof generation or verifier deployment was validated.

## Commit Expectations

Use concise, descriptive commit subjects. Examples:

```text
fix(soroban): reject stale Merkle roots
feat(circuit): bind relayer public input
test(relayer): verify fee simulation inputs
docs: add deployment runbook
```

## Security Reporting

For vulnerabilities, follow [SECURITY.md](SECURITY.md). Do not open a public issue for an exploitable cryptographic, key-handling, token-transfer, or verifier defect.
