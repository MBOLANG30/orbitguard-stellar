import { Horizon, Keypair, TransactionBuilder, Operation, Asset, Memo, Networks } from "@stellar/stellar-sdk";
import { toStroops, fromStroops } from "./policy.mjs";

export const HORIZON = process.env.HORIZON_URL ?? "https://horizon-testnet.stellar.org";
export const NETWORK = process.env.STELLAR_NETWORK === "public" ? Networks.PUBLIC : Networks.TESTNET;
export const server = new Horizon.Server(HORIZON);

export async function fundWithFriendbot(publicKey) {
  const res = await fetch(`https://friendbot.stellar.org?addr=${publicKey}`);
  if (!res.ok && res.status !== 400) throw new Error(`friendbot ${res.status}`);
  return res.status;
}

/** Pay native XLM with a text memo (the payment nonce). Returns tx hash. */
export async function payXlm({ secret, destination, amountXlm, memo }) {
  const kp = Keypair.fromSecret(secret);
  const account = await server.loadAccount(kp.publicKey());
  const tx = new TransactionBuilder(account, { fee: "1000", networkPassphrase: NETWORK })
    .addOperation(Operation.payment({ destination, asset: Asset.native(), amount: String(amountXlm) }))
    .addMemo(Memo.text(memo))
    .setTimeout(120).build();
  tx.sign(kp);
  const result = await server.submitTransaction(tx);
  return result.hash;
}

/**
 * Verify on-chain that `txHash` paid at least `amountXlm` native XLM to
 * `destination` carrying memo `nonce`. This is the merchant-side check that
 * turns a 402 challenge into served content — no trust in the client.
 */
export async function verifyPayment({ txHash, destination, amountXlm, nonce }) {
  let tx;
  try { tx = await server.transactions().transaction(txHash).call(); }
  catch { return { ok: false, reason: "transaction not found on Horizon" }; }
  if (!tx.successful) return { ok: false, reason: "transaction failed on-chain" };
  if (tx.memo_type !== "text" || tx.memo !== nonce)
    return { ok: false, reason: `memo mismatch (expected nonce ${nonce})` };
  const ops = await server.operations().forTransaction(txHash).call();
  const paid = ops.records
    .filter((o) => o.type === "payment" && o.to === destination && o.asset_type === "native")
    .reduce((sum, o) => sum + toStroops(o.amount), 0n);
  if (paid < toStroops(amountXlm))
    return { ok: false, reason: `paid ${fromStroops(paid)} XLM, need ${amountXlm} XLM to ${destination}` };
  // SDK exposes the ledger number as ledger_attr (tx.ledger is a call builder).
  return { ok: true, payer: tx.source_account, paidXlm: fromStroops(paid), ledger: tx.ledger_attr };
}
