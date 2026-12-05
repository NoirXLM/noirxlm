import "dotenv/config";
import express from "express";
import cors from "cors";
import { MerkleTree } from "./merkle.js";
import { relayUnshield, rpcServer } from "./stellar.js";

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));

const tree = new MerkleTree(process.env.MERKLE_STORE_PATH ?? "./data/merkle-tree.json");

app.get("/api/merkle-proof/:commitment", (req, res) => {
  try { res.json(tree.getProof(req.params.commitment)); }
  catch (error) { res.status(404).json({ error: (error as Error).message }); }
});

app.post("/api/relay", async (req, res) => {
  try {
    const { proofHex, rootHex, nullifierHashHex, recipientAddress, fee = 0 } = req.body;
    if (!proofHex || !rootHex || !nullifierHashHex || !recipientAddress) {
      return res.status(400).json({ error: "missing relay fields" }); }
    const secretKey = process.env.RELAYER_SECRET_KEY;
    const contractId = process.env.SHIELDED_POOL_CONTRACT_ID;
    if (!secretKey || !contractId) return res.status(503).json({ error: "relayer not configured" });

    const txHash = await relayUnshield({
      rpcUrl: process.env.SOROBAN_RPC_URL ?? "https://soroban-testnet.stellar.org",
      networkPassphrase: process.env.STELLAR_NETWORK_PASSPHRASE ?? "Test SDF Network ; September 2015",
      secretKey,
      contractId,
      proofHex,
      rootHex,
      nullifierHashHex,
      recipientAddress,
      relayerAddress: process.env.RELAYER_PUBLIC_ADDRESS ?? "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
      fee,
    });
    res.json({ txHash, status: "submitted" });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

app.get("/api/status", async (_req, res) => {
  const index = tree.size;
  res.json({
    tvl: index,
    nextIndex: index,
    relayerAddress: process.env.RELAYER_PUBLIC_ADDRESS ?? null,
    minimumRelayerFee: Number(process.env.RELAYER_MIN_FEE ?? 100),
  });
});

const port = Number(process.env.PORT ?? 3001);
app.listen(port, () => console.log(`NoirXLM relayer listening on ${port}`));
