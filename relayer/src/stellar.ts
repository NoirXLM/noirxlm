import {
  Contract,
  Keypair,
  Networks,
  rpc,
  TransactionBuilder,
  nativeToScVal,
  xdr,
  Address,
} from "@stellar/stellar-sdk";

export function rpcServer(url: string) {
  return new rpc.Server(url, { allowHttp: url.startsWith("http://") });
}

export async function relayUnshield(args: {
  rpcUrl: string;
  networkPassphrase: string;
  secretKey: string;
  contractId: string;
  proofHex: string;
  rootHex: string;
  nullifierHashHex: string;
  recipientAddress: string;
  relayerAddress: string;
  fee: number;
}) {
  const server = rpcServer(args.rpcUrl);
  const source = Keypair.fromSecret(args.secretKey);
  const account = await server.getAccount(source.publicKey());
  const contract = new Contract(args.contractId);

  const proof = Buffer.from(args.proofHex.replace(/^0x/, ""), "hex");
  const op = contract.call(
    "unshield",
    xdr.ScVal.scvBytes(proof),
    nativeToScVal(Buffer.from(args.rootHex.replace(/^0x/, ""), "hex"), { type: "bytes" }),
    nativeToScVal(Buffer.from(args.nullifierHashHex.replace(/^0x/, ""), "hex"), { type: "bytes" }),
    new Address(args.recipientAddress).toScVal(),
    new Address(args.relayerAddress).toScVal(),
    nativeToScVal(args.fee, { type: "i128" }),
  );

  const tx = new TransactionBuilder(account, { fee: "100", networkPassphrase: args.networkPassphrase })
    .addOperation(op)
    .setTimeout(30)
    .build();

  const simulated = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(simulated)) throw new Error(simulated.error);
  const prepared = rpc.assembleTransaction(tx, simulated).build();
  prepared.sign(source);
  const submitted = await server.sendTransaction(prepared);
  if (submitted.status === "ERROR") throw new Error(JSON.stringify(submitted.errorResult));
  return submitted.hash;
}
