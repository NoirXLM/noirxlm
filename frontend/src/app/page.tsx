"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Copy, LockKeyhole, Wallet } from "lucide-react";
import { connectWallet } from "@/lib/freighter";
import { poseidon2Hash, randomHex, bigintToHex } from "@/lib/poseidon";

const RELAYER_URL = process.env.NEXT_PUBLIC_RELAYER_URL ?? "http://localhost:3001";

export default function Home() {
  const [tab, setTab] = useState<"shield" | "unshield">("shield");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [recipient, setRecipient] = useState("");
  const [saved, setSaved] = useState(false);
  const [relay, setRelay] = useState(true);
  const [stage, setStage] = useState("");
  const [result, setResult] = useState("");
  const [status, setStatus] = useState<any>(null);

  useEffect(() => {
    fetch(`${RELAYER_URL}/api/status`).then(r => r.ok ? r.json() : null).then(setStatus).catch(() => null);
  }, []);

  async function generateNote() {
    const nullifier = randomHex(31);
    const secret = randomHex(31);
    const commitment = bigintToHex(poseidon2Hash([BigInt(`0x${nullifier}`), BigInt(`0x${secret}`)], 2));
    const network = process.env.NEXT_PUBLIC_STELLAR_NETWORK ?? "testnet";
    setNote(`noirxlm-v1-${network}-100-${nullifier}-${secret}`);
    setResult(`Commitment: ${commitment}`);
  }

  async function copyNote() {
    await navigator.clipboard.writeText(note);
  }

  async function proveAndWithdraw() {
    setResult("");
    const parts = note.trim().split("-");
    if (parts.length !== 7) { setStage("Invalid Secret Note"); return; }
    const [, , , , , nullifier, secret] = parts;
    const recipientMatch = /^G[A-Z2-7]{55}$/.test(recipient);
    if (!recipientMatch) { setStage("Enter a valid G... Stellar address"); return; }

    setStage("Fetching Merkle path...");
    const commitment = bigintToHex(poseidon2Hash([BigInt(`0x${nullifier}`), BigInt(`0x${secret}`)], 2));
    const proofResponse = await fetch(`${RELAYER_URL}/api/merkle-proof/${commitment}`);
    if (!proofResponse.ok) throw new Error("Deposit not found in relayer index");
    const merkle = await proofResponse.json();
    const nullifierHash = bigintToHex(poseidon2Hash([BigInt(`0x${nullifier}`)], 2));

    const worker = new Worker(new URL("../workers/prover.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = async (event) => {
      if (event.data.error) { setStage(event.data.error); worker.terminate(); return; }
      setStage(event.data.stage);
      if (event.data.proofHex) {
        setStage("Relaying transaction...");
        const response = await fetch(`${RELAYER_URL}/api/relay`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            proofHex: event.data.proofHex,
            rootHex: merkle.root,
            nullifierHashHex: nullifierHash,
            recipientAddress: recipient,
            fee: 100,
          }),
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "Relay failed");
        setResult(payload.txHash);
        setStage("Proof relayed");
        worker.terminate();
      }
    };
    worker.postMessage({
      circuitUrl: "/circuits/noirxlm.json",
      inputs: {
        nullifier: BigInt(`0x${nullifier}`).toString(),
        secret: BigInt(`0x${secret}`).toString(),
        merkle_path: merkle.path,
        index_bits: merkle.indexBits,
        root: merkle.root,
        nullifier_hash: nullifierHash,
        recipient: "1",
        relayer: "1",
        fee: "100",
      },
    });
  }

  const anonymity = status?.nextIndex ?? 0;

  return (
    <main className="min-h-screen px-5 py-6 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 flex items-center justify-between border-b border-zinc-800 pb-5">
          <div className="flex items-center gap-3"><div className="grid h-9 w-9 place-items-center border border-emerald-400/40 bg-emerald-400/10"><LockKeyhole size={18} className="text-emerald-400" /></div><div><p className="font-bold tracking-widest">NOIRXLM</p><p className="text-xs text-zinc-500">STELLAR SHIELD</p></div></div>
          <button onClick={async () => setAddress(await connectWallet())} className="flex h-10 items-center gap-2 border border-zinc-700 px-3 text-sm hover:border-emerald-400"><Wallet size={16} />{address ? `${address.slice(0,5)}...${address.slice(-5)}` : "Connect"}</button>
        </header>

        <section className="grid gap-5 lg:grid-cols-[1fr_280px]">
          <div className="border border-zinc800 bg-zinc-950/60">
            <div className="grid grid-cols-2 border-b border-zinc-800">
              <button onClick={() => setTab("shield")} className={`flex h-12 items-center justify-center gap-2 text-sm ${tab === "shield" ? "border-b-2 border-emerald-400 text-emerald-400" : "text-zinc-500"}`}><ArrowDownToLine size={16}/>Shield</button>
              <button onClick={() => setTab("unshield")} className={`flex h-12 items-center justify-center gap-2 text-sm ${tab === "unshield" ? "border-b-2 border-violet-400 text-violet-300" : "text-zinc-500"}`}><ArrowUpFromLine size={16}/>Unshield</button>
            </div>

            {tab === "shield" ? (
              <div className="p-5 sm:p-7">
                <p className="mb-2 text-xs uppercase text-zinc-500">Fixed denomination</p>
                <p className="mb-7 text-3xl font-semibold">100 <span className="text-lg text-zinc-500">XLM</span></p>
                <button onClick={generateNote} disabled={!address} className="h-11 w-full border border-emerald-400/50 bg-emerald-400/10 text-sm text-emerald-300 disabled:cursor-not-allowed disabled:opacity-40">Generate Secret Note</button>
                {note && <div className="mt-5">
                  <label className="mb-2 block text-xs text-zinc-500">Recovery note</label>
                  <div className="flex border border-zinc-800"><input readOnly value={note} className="min-w-0 flex-1 bg-transparent px-3 py-3 text-xs"/><button onClick={copyNote} className="w-11 border-l border-zinc-800 text-zinc-400" title="Copy secret note"><Copy size={15} className="mx-auto"/></button></div>
                  <label className="mt-4 flex items-center gap-3 text-sm text-zinc-400"><input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="h-4 w-4 accent-emerald-400"/>I have saved my recovery note</label>
                  <button disabled={!saved || !address} className="mt-4 h-11 w-full bg-emerald-400 text-sm font-bold text-zinc-950 disabled:opacity-40">Deposit 100 XLM</button>
                </div>}
              </div>
            ) : (
              <div className="p-5 sm:p-7">
                <label className="mb-2 block text-xs text-zinc-500">Secret Note</label>
                <textarea value={note} onChange={(e) => setNote(e.target.value)} className="h-20 w-full resize-none border border-zinc-800 bg-transparent p-3 text-xs" placeholder="noirxlm-v1-testnet-100-..." />
                <label className="mb-2 mt-5 block text-xs text-zinc-500">Recipient G... address</label>
                <input value={recipient} onChange={(e) => setRecipient(e.target.value)} className="h-11 w-full border border-zinc-800 bg-transparent px-3 text-sm" placeholder="G..." />
                <div className="mt-5 flex border border-zinc-800 p-1">
                  <button onClick={() => setRelay(true)} className={`h-9 flex-1 text-xs ${relay ? "bg-violet-500/20 text-violet-300" : "text-zinc-500"}`}>Relayer</button>
                  <button onClick={() => setRelay(false)} className={`h-9 flex-1 text-xs ${!relay ? "bg-zinc-800 text-zinc-200" : "text-zinc-500"}`}>Self relay</button>
                </div>
                <button onClick={proveAndWithdraw} className="mt-5 h-11 w-full bg-violet-500 text-sm font-bold text-white">Generate Proof & Withdraw</button>
                {stage && <p className="mt-4 text-xs text-zinc-400">{stage}</p>}
              </div>
            )}
            {result && (result.startsWith("Commitment") ? <p className="border-t border-zinc-800 px-5 py-3 text-xs text-zinc-400">{result}</p> : <a className="block border-t border-zinc-800 px-5 py-3 text-xs text-emerald-400" target="_blank" href={`https://stellar.expert/explorer/testnet/tx/${result}`}>Explorer: {result.slice(0,16)}...</a>)}
          </div>

          <aside className="h-fit border border-zinc-800 p-5">
            <p className="text-xs uppercase text-zinc-500">Pool state</p>
            <div className="mt-5"><p className="text-2xl font-semibold">{anonymity}</p><p className="mt-1 text-xs text-zinc-500">Anonymity set</p></div>
            <div className="mt-5 border-t border-zinc-800 pt-4"><p className="text-sm">{status?.tvl ?? 0} XLM</p><p className="mt-1 text-xs text-zinc-500">Pool TVL</p></div>
          </aside>
        </section>

        <section className="mt-5 border border-zinc-800"><div className="border-b border-zinc-800 px-5 py-3 text-xs text-zinc-500">POOL ACTIVITY</div><div className="px-5 py-8 text-center text-xs text-zinc-600">Waiting for shielded events</div></section>
      </div>
    </main>
  );
}
