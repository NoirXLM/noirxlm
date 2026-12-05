#!/usr/bin/env sh
set -eu

cargo test --manifest-path contracts/shielded_pool/Cargo.toml --features test-mock-verifier
npm run build --prefix relayer
npm run build --prefix frontend
