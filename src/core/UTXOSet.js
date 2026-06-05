/**
 * Unspent Transaction Output set.
 * Maps "txId:outputIndex" → { txId, outputIndex, address, amount }
 */
class UTXOSet {
  constructor() {
    this.utxos = new Map();
  }

  /** Canonical map key */
  static key(txId, outputIndex) {
    return `${txId}:${outputIndex}`;
  }

  /**
   * Register all outputs of a transaction as unspent.
   */
  add(tx) {
    for (let i = 0; i < tx.outputs.length; i++) {
      const output = tx.outputs[i];
      const key = UTXOSet.key(tx.id, i);
      this.utxos.set(key, {
        txId: tx.id,
        outputIndex: i,
        address: output.address,
        amount: output.amount,
      });
    }
  }

  /**
   * Remove the UTXOs consumed by a transaction's inputs.
   */
  spend(tx) {
    for (const input of tx.inputs) {
      const key = UTXOSet.key(input.txId, input.outputIndex);
      this.utxos.delete(key);
    }
  }

  /**
   * Spend inputs then add outputs (full application of a tx).
   */
  applyTransaction(tx) {
    this.spend(tx);
    this.add(tx);
  }

  /**
   * Apply every transaction in a block.
   */
  applyBlock(transactions) {
    for (const tx of transactions) {
      this.applyTransaction(tx);
    }
  }

  /**
   * Sum of all UTXO amounts belonging to an address.
   */
  getBalance(address) {
    let balance = 0;
    for (const utxo of this.utxos.values()) {
      if (utxo.address === address) {
        balance += utxo.amount;
      }
    }
    return balance;
  }

  /**
   * Return array of UTXOs belonging to an address.
   */
  getUnspentForAddress(address) {
    const result = [];
    for (const utxo of this.utxos.values()) {
      if (utxo.address === address) {
        result.push(utxo);
      }
    }
    return result;
  }

  /**
   * Does a specific UTXO exist?
   */
  has(txId, outputIndex) {
    return this.utxos.has(UTXOSet.key(txId, outputIndex));
  }

  /**
   * Deep-copy this UTXO set.
   */
  clone() {
    const copy = new UTXOSet();
    for (const [key, val] of this.utxos.entries()) {
      copy.utxos.set(key, { ...val });
    }
    return copy;
  }

  /**
   * Serialize to a plain array.
   */
  toJSON() {
    return Array.from(this.utxos.entries()).map(([key, val]) => ({
      key,
      ...val,
    }));
  }

  /**
   * Reconstruct from serialized array.
   */
  static fromJSON(entries) {
    const set = new UTXOSet();
    for (const entry of entries) {
      const key = entry.key || UTXOSet.key(entry.txId, entry.outputIndex);
      set.utxos.set(key, {
        txId: entry.txId,
        outputIndex: entry.outputIndex,
        address: entry.address,
        amount: entry.amount,
      });
    }
    return set;
  }
}

module.exports = { UTXOSet };
