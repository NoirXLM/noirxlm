import { UltraHonkBackend } from "@aztec/bb.js";
import { Noir } from "@noir-lang/noir_js";

self.onmessage = async (event: MessageEvent) => {
  const { circuitUrl, inputs } = event.data;
  try {
    self.postMessage({ stage: "Fetching Merkle path..." });
    const circuitResponse = await fetch(circuitUrl);
    if (!circuitResponse.ok) throw new Error(`Circuit artifact unavailable: ${circuitResponse.status}`);
    const circuit = await circuitResponse.json();

    self.postMessage({ stage: "Generating ZK witness..." });
    const noir = new Noir(circuit);
    const witness = await noir.execute(inputs);

    self.postMessage({ stage: "Computing UltraHonk proof in WASM..." });
    const backend = new UltraHonkBackend(circuit.bytecode);
    const proof = await backend.generateProof(witness.witness);

    self.postMessage({ stage: "Relaying transaction...", proofHex: `0x${Buffer.from(proof.proof).toString("hex")}` });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
