# NoirXLM

**A depth-20 zero-knowledge shielded pool for Stellar, built with Noir, UltraHonk, and Soroban.**

NoirXLM lets a depositor shield fixed-denomination XLM or SAC-compatible assets, retain a recovery note, and later prove membership and spend authorization without revealing the connection between shield and unshield transactions.

![NoirXLM Shield interface preview](docs/noirxlm-ui-preview.png)

> **MVP status:** The monorepo, contract, indexer, relayer, and frontend scaffolding are implemented and locally buildable. This is not production-ready cryptography. Before Testnet or mainnet use, exact BN254 Poseidon2 constants, a compiled circuit, an audited verifier deployment, and a complete end-to-end cryptographic test are required.

## How It Works

```mermaid
flowchart LR
    D[Depositor + Freighter] -->|Shield 100 XLM| P[ShieldedPool Contract]
    P -->|ShieldEvent| R[Relayer + Merkle Indexer]
    U[Private Withdraw UI] -->|Secret note| R
    R -->|Merkle path| U
    U -->|UltraHonk proof in Web Worker| B[Browser WASM Prover]
    B -->|Proof + public inputs| R
    R -->|Simulate, sign, submit| P
    P -->|Recipient payout + relayer fee| T[Stellar recipient]
    P -->|Cross-contract verification| V[UltraHonk Verifier]
```

### Deposit flow

1. The browser generates a 31-byte nullifier and secret.
2. Poseidon2 derives a commitment and a recoverable secret note is shown to the user.
3. Freighter submits `shield()`, transferring the fixed denomination to the pool contract.
4. Soroban inserts the commitment into the incremental depth-20 Merkle tree.
5. `ShieldEvent` is observed by the relayer and persisted in its local index.

### Withdrawal flow

1. The user enters the secret note and a recipient `G...` Stellar address.
2. The relayer returns the commitment's Merkle path and index bits.
3. A Web Worker generates the Noir witness and UltraHonk proof locally.
4. The relayer serializes public inputs and invokes the deployed verifier through the pool contract.
5. The pool rejects unknown roots, double spends, invalid fees, and invalid proofs.
6. The recipient receives `denomination - fee`; the relayer receives the fee when non-zero.

## Repository Layout

| Workspace | Responsibility |
| --- | --- |
| [`circuits/`](circuits) | Noir 1.0+ withdrawal circuit, witness inputs, VK build script |
| [`contracts/shielded_pool/`](contracts/shielded_pool) | Soroban pool, Poseidon2 helpers, incremental Merkle frontier, verifier cross-call |
| [`relayer/`](relayer) | Express API, Soroban event indexer, Merkle proof service, transaction simulation and relay |
| [`frontend/`](frontend) | Next.js interface, Freighter wallet integration, browser WASM prover worker |
| [`docs/`](docs) | Documentation assets, including the generated UI preview |

## Cryptographic Design

| Parameter | Value |
| --- | --- |
| Field | BN254 scalar field |
| Poseidon2 hash width for commitments | `t = 3` |
| Poseidon2 hash width for nullifiers | `t = 2` |
| S-box degree | `d = 5` |
| Full rounds | `RF = 8` |
| Partial rounds | `RP = 56` |
| Merkle depth | `20` |
| Proof system | UltraHonk |
| Fixed denomination | `100 XLM` / configurable SAC denomination |

A commitment is computed as:

```text
commitment = Poseidon2(nullifier, secret)
nullifierHash = Poseidon2(nullifier)
MerkleRoot = Poseidon2 depth-20 inclusion root
```

The withdrawal circuit binds `root`, `nullifier_hash`, `recipient`, `relayer`, and `fee` as public inputs. Recipient and relayer addresses are also constrained through field-element encoding rather than being omitted from the proof transcript.

### Parameter alignment status

Exact Noir, Soroban, and TypeScript Poseidon2 matrices and round constants must be identical. The repository exposes the Protocol 25 host-function interface and round-count parameters, but placeholder or zero constants must not be used for a deployed pool.

Before deployment:

1. Generate or source the exact BN254 width-3 and width-2 parameter sets used by Noir 1.0+.
2. Insert identical external/internal matrices and constants into the Soroban helper.
3. Add fixed known-vector tests for inputs `[1, 2]` across Noir, Rust, and TypeScript.
4. Confirm the Noir sponge, commitment, nullifier, and Merkle root results match all implementations byte-for-byte.

## Prerequisites

- Rust 1.85 or newer
- Cargo and the `wasm32-unknown-unknown` target
- Node.js 22 and npm 10+
- Noir 1.0+ with `nargo`
- Barretenberg `bb`
- Stellar CLI (`stellar`)
- A funded Stellar Testnet account
- Freighter browser extension
- Docker, optionally, for a local Stellar quickstart

## Initial Setup

```bash
# Copy environment templates
cp .env.example .env
cp .env.example frontend/.env.local

# Install JavaScript workspaces
npm install
npm install --prefix relayer
npm install --prefix frontend

# Install the Soroban WASM target
rustup target add wasm32-unknown-unknown
```

Configure the shared variables in `.env` and browser-visible variables in `frontend/.env.local`:

```dotenv
SOROBAN_RPC_URL=https://soroban-testnet.stellar.org
STELLAR_NETWORK_PASSPHRASE="Test SDF Network ; September 2015"
SHIELDED_POOL_CONTRACT_ID=
ULTRAHONK_VERIFIER_CONTRACT_ID=
TOKEN_CONTRACT_ID=
RELAYER_SECRET_KEY=
RELAYER_MIN_FEE=100
NEXT_PUBLIC_RELAYER_URL=http://localhost:3001
NEXT_PUBLIC_STELLAR_NETWORK=testnet
```

Never put `RELAYER_SECRET_KEY` in `NEXT_PUBLIC_*` variables or commit a populated `.env` file.

## Build and Test

Run all available package validations from the repository root:

```bash
./build.sh
```

Or run them individually:

```bash
# Contract: mock verifier plus shield, unshield, double-spend, root, and fee tests
cd contracts/shielded_pool
cargo test --features test-mock-verifier

# Relayer TypeScript
cd ../../relayer
npm run build

# Next.js production build
cd ../frontend
npm run build
```

The contract test suite currently passes five mock-verifier scenarios:

- Shield insertion and index progression
- Valid unshield and fee distribution
- Double-spend rejection
- Unknown-root rejection
- Recipient and relayer payout amounts

## Build the Noir Circuit

Install Noir and Barretenberg, then:

```bash
cd circuits
./build.sh
```

The build script performs:

1. `nargo compile`
2. `nargo execute`
3. `bb write_vk`, when `bb` is available
4. Artifact copies to `frontend/public/circuits/` and `relayer/artifacts/`

Noir/BB binaries were unavailable during this environment's build, so `nargo` compilation and live WASM proof generation are not claimed here.

## Build the Soroban Contract

```bash
cd contracts/shielded_pool
cargo build --release --target wasm32-unknown-unknown
```

For deployment, do not enable `test-mock-verifier`. That feature bypasses proof verification and must be used only in local unit tests.

## Deploy the UltraHonk Verifier

```bash
cd contracts
git clone https://github.com/NethermindEth/rs-soroban-ultrahonk ultrahonk
cd ultrahonk
```

Build and deploy the verifier using the generated verification key for the exact Noir circuit:

```bash
stellar contract build
stellar contract deploy \
  --wasm target/wasm32-unknown-unknown/release/<verifier-wasm> \
  --network testnet
```

Record the deployed verifier contract ID, then set `ULTRAHONK_VERIFIER_CONTRACT_ID` in `.env`.

## Deploy ShieldedPool

Build and deploy the pool WASM:

```bash
cd contracts/shielded_pool
stellar contract build
stellar contract deploy \
  --wasm target/wasm32-unknown-unknown/release/noirxlm_shielded_pool.wasm \
  --network testnet
```

Initialize the contract with the verifier, asset SAC, and fixed denomination:

```bash
stellar contract invoke \
  --id <POOL_CONTRACT_ID> \
  --network testnet \
  -- __constructor \
  --admin <ADMIN_ADDRESS> \
  --verifier <ULTRAHONK_VERIFIER_CONTRACT_ID> \
  --token <NATIVE_OR_USDC_SAC_ADDRESS> \
  --denomination 1000000000
```

Update `.env` and `frontend/.env.local` with `SHIELDED_POOL_CONTRACT_ID` and `TOKEN_CONTRACT_ID`.

## Run Locally

Start the relayer:

```bash
cd relayer
cp ../.env .env
npm run dev
```

The API is available at `http://localhost:3001`:

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/status` | `GET` | Pool index, TVL state, relayer address, minimum fee |
| `/api/merkle-proof/:commitment` | `GET` | Merkle path and index bits |
| `/api/relay` | `POST` | Simulate, sign, and submit an unshield transaction |

Start the frontend in a separate terminal:

```bash
cd frontend
npm run dev
```

Open `http://localhost:3000`, or use the alternate port shown by Next.js if port `3000` is occupied.

## Testnet Walkthrough

1. Connect a Testnet account with Freighter.
2. Fund the account with XLM and connect to the Shield tab.
3. Generate a secret note and explicitly save it.
4. Submit `shield()` for the fixed 100 XLM denomination.
5. Wait for the relayer to process `ShieldEvent` and persist the commitment.
6. Open the Unshield tab and enter the secret note.
7. Enter any valid recipient `G...` address. Relayer mode is recommended for a recipient with no XLM balance.
8. Fetch the Merkle path and generate the UltraHonk proof locally.
9. Use the relayer endpoint to simulate, sign, and submit the withdrawal.
10. Verify the payout and fee on Stellar Expert.

## Security and Operational Caveats

- Secret notes contain high-value private material. The user must store them offline and never share or paste them into untrusted applications.
- Losing a secret note prevents recovery of the shielded deposit.
- Relayers can observe timing and request metadata, including destination address, even though they cannot learn the Merkle leaf or nullifier secret.
- The pool's nullifier, known-root, fee, and proof checks must remain final before any asset transfer.
- Exact Poseidon2 parameter alignment is mandatory; a mismatch causes valid proofs or roots to fail unpredictably.
- The audited verifier artifact and circuit verification key must correspond exactly.
- The current implementation requires additional event synchronization, persistence, monitoring, rate limits, replay protection, and Key Accounts/Custody hardening before production use.

## Known Environment Limitations

- Noir/Barretenberg binaries were not available in the original build environment.
- Live proof generation and verifier deployment have not been executed.
- Soroban Poseidon2 round constants are not populated from the exact Noir parameter set and must be completed before deployment.
- The UI is a working MVP and should be verified against the final contract ABI and deployed network configuration.

## Contributing and Security

- Read [CONTRIBUTING.md](CONTRIBUTING.md) before changing the circuit, contract ABI, cryptographic encoding, relayer, or frontend.
- Report vulnerabilities privately through [SECURITY.md](SECURITY.md).

Changes affecting Poseidon2, commitment fields, Merkle indexing, public-input encoding, or the contract ABI should include matching Noir, Rust, TypeScript, and integration tests.
