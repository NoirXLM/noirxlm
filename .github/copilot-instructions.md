# NoirXLM workspace instructions

- Keep Noir, Soroban Poseidon2, and TypeScript implementations parameter-identical.
- Use depth 20 and BN254 Poseidon2 width 3 for 2-to-1 hashes and width 2 for nullifiers.
- Run focused package validation after every implementation slice.
- Do not claim live proof generation or verifier deployment until Noir/BB tools are available and tested.
