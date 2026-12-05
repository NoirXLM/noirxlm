# Security Policy

## Project Status

NoirXLM is a cryptographic MVP, not an audited production system. Its circuit parameters, verifier integration, deployment scripts, Merkle indexer, and relayer require independent cryptographic, smart-contract, and operational review before testnet or mainnet deployment.

Do not fund a pool, publish a verification key, or process real deposits until the checks in this policy have been completed.

## Supported Versions

| Component | Support status |
| --- | --- |
| Local mock-verifier contract tests | Supported for development |
| Testnet deployment | Experimental; no security guarantee |
| Mainnet deployment | Not supported |
| Third-party dependencies | Supported only after dependency review |

## Reporting a Vulnerability

Please report security issues privately to the repository maintainers. Do not open a public issue containing secrets, proof data, private keys, exploit details, or a reproducible attack.

Include:

- Component and affected file or contract method
- Reproduction steps or a minimal test case
- Impact assessment
- Relevant network, commit, and dependency versions
- Proposed mitigation, if available

Do not test vulnerabilities against live funds or deployed pools without written authorization.

## Critical Areas

The following areas require particular review:

### Poseidon2 and Merkle alignment

- Noir, Soroban, and TypeScript must use identical BN254 parameters and round constants.
- Width, degree, full-round count, partial-round count, sponge capacity, and output encoding must match.
- Merkle bit direction must remain `0 = left` and `1 = right` across all implementations.
- Placeholder constants, unconstrained field values, and modulo or endianness mismatches are severe cryptographic defects.

### Circuit public inputs

The withdrawal circuit must bind:

- Merkle root
- Nullifier hash
- Recipient field
- Relayer field
- Fee field

A proof must not be reusable under modified public inputs. Recipient and relayer encoding must be unambiguous and reproducible in Noir, Rust, and TypeScript.

### Nullifiers and roots

- A nullifier must be marked spent before or atomically with asset payout.
- A spent nullifier must never be accepted again.
- Only approved roots inside the ring buffer may be accepted.
- The ring buffer, storage TTL, and root size must prevent expired or stale roots from becoming usable unexpectedly.

### Verifier integration

- The release contract must use the real UltraHonk verifier cross-contract call.
- `test-mock-verifier` must never be enabled in a deployed WASM build.
- Verification-key and circuit bytecode hashes must correspond to the deployed verifier.
- Cross-contract return values must be checked before any transfer.

### Asset and fee handling

- Fee must be non-negative and strictly below the pool denomination.
- Payout must equal `denomination - fee`.
- Transfers must use the configured SAC token contract.
- Recipient, relayer, and pool addresses must not be confused in token calls.

### Relayer

- Simulate every unshield transaction before signing or submission.
- Validate proof and public-input formats before RPC calls.
- Never expose or log the relayer secret key.
- Add rate limits, replay controls, request timeouts, queue limits, and monitoring.
- Treat RPC event data and API inputs as untrusted.

### Frontend and wallet handling

- Never transmit or persist the secret note without explicit user intent.
- Clear private prover state after proof completion where practical.
- Validate `G...` recipient addresses before proof or transaction construction.
- Treat fetched Merkle paths as untrusted and recompute or verify commitments locally.
- Do not replace a missing circuit artifact with placeholder witness or proof data.

## Required Pre-Deployment Checklist

Before a Testnet deployment:

- [ ] Noir, Rust, and TypeScript Poseidon2 vectors match for width 2 and width 3.
- [ ] An independent reviewer verifies all Merkle encoding and index-bit behavior.
- [ ] The circuit compiles with the project toolchain and executes known-valid witnesses.
- [ ] The verification key corresponds to the compiled circuit.
- [ ] The real verifier contract is deployed and cross-contract tests pass.
- [ ] Release WASM is built without `test-mock-verifier`.
- [ ] Soroban storage TTL behavior is tested for roots and nullifiers.
- [ ] Fee, payout, authorization, unknown-root, and double-spend tests pass.
- [ ] Relayer simulation is tested against valid and invalid transactions.
- [ ] Secrets and private keys are excluded from logs and repository history.

Before mainnet:

- [ ] Complete an external cryptographic audit.
- [ ] Complete a Soroban smart-contract audit.
- [ ] Complete a relayer and browser-threat-model review.
- [ ] Run a bug-bounty or staged security review.
- [ ] Establish pause, upgrade, incident-response, key-rotation, and treasury procedures.

## Disclosure Expectations

Maintainers should acknowledge reports promptly, keep reporters informed of assessment and remediation progress, coordinate disclosure timing, and publish a concise advisory after a fix is available. Exact response times should be agreed after the project team is active.
