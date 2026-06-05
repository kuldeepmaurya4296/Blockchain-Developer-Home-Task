/**
 * Pool of unconfirmed transactions awaiting inclusion in a block.
 */
class Mempool {
  constructor() {
    this.transactions = new Map();
  }

  /**
   * Add a transaction to the mempool.
   * Rejects coinbase, duplicates, and invalid signatures.
   */
  add(transaction) {
    if (transaction.isCoinbase()) {
      throw new Error('Coinbase transactions cannot be added to mempool');
    }

    if (this.transactions.has(transaction.id)) {
      throw new Error('Transaction already in mempool');
    }

    if (!transaction.verify()) {
      throw new Error('Invalid transaction signature');
    }

    this.transactions.set(transaction.id, transaction);
  }

  /**
   * Remove a transaction by ID.
   */
  remove(transactionId) {
    this.transactions.delete(transactionId);
  }

  /**
   * Remove many transactions by their IDs.
   */
  removeMany(ids) {
    for (const id of ids) {
      this.transactions.delete(id);
    }
  }

  /**
   * Get pending transactions (up to limit).
   */
  getPending(limit = 100) {
    const all = Array.from(this.transactions.values());
    return all.slice(0, limit);
  }

  /**
   * Check if a transaction is in the mempool.
   */
  has(transactionId) {
    return this.transactions.has(transactionId);
  }

  /**
   * Clear all pending transactions.
   */
  clear() {
    this.transactions.clear();
  }

  /**
   * Number of pending transactions.
   */
  size() {
    return this.transactions.size;
  }
}

module.exports = { Mempool };
