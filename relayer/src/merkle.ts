import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { bn254 } from "@taceo/poseidon2";

export const DEPTH = 20;

function bigIntFromHex(hex: string): bigint {
  return BigInt(`0x${hex.replace(/^0x/, "") || "0"}`);
}

export function poseidon2Hash2(leftHex: string, rightHex: string): string {
  const state = bn254.t3.permutation([bigIntFromHex(leftHex), bigIntFromHex(rightHex), 0n]);
  return state[0].toString(16).padStart(64, "0");
}

export class MerkleTree {
  private leaves = new Map<string, number>();
  private filled: (string | undefined)[] = [];
  private zeros: string[] = [];
  private currentRoot = "";

  constructor(private persistPath: string) {
    this.zeros[0] = "00".repeat(32);
    for (let level = 1; level <= DEPTH; level++) {
      this.zeros[level] = poseidon2Hash2(this.zeros[level - 1], this.zeros[level - 1]);
    }
    this.currentRoot = this.zeros[DEPTH];
    if (existsSync(persistPath)) {
      const saved = JSON.parse(readFileSync(persistPath, "utf8"));
      this.leaves = new Map(saved.leaves);
      this.filled = saved.filled;
      this.currentRoot = saved.root ?? this.zeros[DEPTH];
    }
  }

  insert(commitment: string): number {
    const normalized = commitment.toLowerCase().replace(/^0x/, "");
    if (this.leaves.has(normalized)) throw new Error("commitment already inserted");
    const index = this.leaves.size;
    this.leaves.set(normalized, index);

    let current = normalized.padStart(64, "0");
    let cursor = index;
    for (let level = 0; level < DEPTH; level++) {
      if ((cursor & 1) === 1) {
        current = poseidon2Hash2(this.filled[level] ?? this.zeros[level], current);
      } else {
        this.filled[level] = current;
        current = poseidon2Hash2(current, this.zeros[level]);
      }
      cursor >>= 1;
    }
    this.currentRoot = current;
    this.persist();
    return index;
  }

  getProof(commitment: string) {
    const normalized = commitment.toLowerCase().replace(/^0x/, "");
    const index = this.leaves.get(normalized);
    if (index === undefined) throw new Error("commitment not found");

    const path: string[] = [];
    const indexBits: number[] = [];
    let cursor = index;
    for (let level = 0; level < DEPTH; level++) {
      let sibling: string;
      if ((cursor & 1) === 1) {
        sibling = this.filled[level] ?? this.zeros[level];
        indexBits.push(1);
      } else {
        sibling = this.zeros[level];
        indexBits.push(0);
      }
      path.push(sibling);
      cursor >>= 1;
    }

    return { commitment: normalized, leafIndex: index, path, indexBits, root: this.root };
  }

  get root() { return this.currentRoot; }

  get size() { return this.leaves.size; }

  persist() {
    mkdirSync(this.persistPath.substring(0, this.persistPath.lastIndexOf("/")), { recursive: true });
    writeFileSync(this.persistPath, JSON.stringify({
      leaves: [...this.leaves.entries()],
      filled: this.filled,
      root: this.currentRoot,
    }));
  }
}
