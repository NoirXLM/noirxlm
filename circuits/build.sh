#!/usr/bin/env sh
set -eu

cd "$(dirname "$0")"
mkdir -p ../frontend/public/circuits ../relayer/artifacts ./target

nargo compile
nargo execute

if command -v bb >/dev/null 2>&1; then
  bb write_vk -b ./target/noirxlm.json -o ./target/vk
  cp ./target/vk ../relayer/artifacts/vk
else
  echo "bb is not installed; verification key generation skipped" >&2
fi

cp ./target/noirxlm.json ../frontend/public/circuits/noirxlm.json
cp ./target/noirxlm.json ../relayer/artifacts/noirxlm.json
