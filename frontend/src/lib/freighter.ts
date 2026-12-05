import { isConnected, requestAccess, signTransaction } from "@stellar/freighter-api";

export async function connectWallet() {
  const available = await isConnected();
  if (!available) throw new Error("Freighter is not available");
  const access = await requestAccess();
  if (access.error) throw new Error(access.error);
  return access.address;
}

export async function signFreighterTransaction(transactionXdr: string, networkPassphrase: string) {
  const result = await signTransaction(transactionXdr, { networkPassphrase });
  if (result.error) throw new Error(result.error);
  return result.signedTxXdr;
}
