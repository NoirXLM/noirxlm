import { bn254 } from "@taceo/poseidon2";

export function hexToBigInt(hex: string): bigint {
  return BigInt(`0x${hex.replace(/^0x/, "") || "0"}`);
}

export function bigintToHex(value: bigint): string {
  return value.toString(16).padStart(64, "0");
}

export function poseidon2Hash(inputs: readonly bigint[], width: 2 | 3 = 3): bigint {
  if (width === 2) {
    return bn254.t2.permutation([inputs[0] ?? 0n, inputs[1] ?? 0n])[0];
  }
  return bn254.t3.permutation([inputs[0] ?? 0n, inputs[1] ?? 0n, 0n])[0];
}

export function poseidon2Hash2(left: string, right: string): string {
  return bigintToHex(poseidon2Hash([hexToBigInt(left), hexToBigInt(right)], 3));
}

export function randomHex(bytes: number): string {
  const result = crypto.getRandomValues(new Uint8Array(bytes));
  return [...result].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
