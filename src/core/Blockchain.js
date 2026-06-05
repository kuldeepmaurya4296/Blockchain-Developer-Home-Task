const { Block, createGenesisBlock } = require('./Block');
const { Transaction } = require('./Transaction');
const { Mempool } = require('./Mempool');
const { UTXOSet } = require('./UTXOSet');
const {
  MINING_REWARD,
  DIFFICULTY_ADJUSTMENT_INTERVAL,
  TARGET_BLOCK_TIME_MS,
} = require('../config');

/**
 * Full blockchain: genesis, mining, validation, difficulty retargeting, chain replace.
 */
class Blockchain {
  /**
   * @param {string} minerAddress  address that receives the genesis coinbase
   * @param {number} difficulty    initial PoW difficulty
   */
  constructor(minerAddress, difficulty = 2) {
    this.difficulty = difficulty;
    this.mempool = new Mempool();
    this.utxoSet = new UTXOSet();
    this.chain = [];
    this.createGenesisBlock(minerAddress);
  }

  /* ──────── Genesis ──────── */

  createGenesisBlock(minerAddress) {
    const coinbase = Transaction.coinbase(minerAddress, MINING_REWARD);
    const genesis = createGenesisBlock(coinbase, this.difficulty);
    this.chain.push(genesis);
    this.utxoSet.applyBlock(genesis.transactions);
  }

  /* ──────── Accessors ──────── */

  getLatestBlock() {
    return this.chain[this.chain.length - 1];
  }

  getBalance(address) {
    return this.utxoSet.getBalance(address);
  }

  /* ──────── Difficulty ──────── */

  getDifficultyForNextBlock() {
    const lastBlock = this.getLatestBlock();

    // Only adjust at the interval boundary
    if (
      this.chain.length <= DIFFICULTY_ADJUSTMENT_INTERVAL ||
      this.chain.length % DIFFICULTY_ADJUSTMENT_INTERVAL !== 0
    ) {
      return lastBlock.difficulty;
    }

    const intervalStart = this.chain[this.chain.length - DIFFICULTY_ADJUSTMENT_INTERVAL];
    const actualTime = lastBlock.timestamp - intervalStart.timestamp;
    const expectedTime = DIFFICULTY_ADJUSTMENT_INTERVAL * TARGET_BLOCK_TIME_MS;

    if (actualTime < expectedTime / 2) {
      return lastBlock.difficulty + 1;
    }
    if (actualTime > expectedTime * 2) {
      return Math.max(1, lastBlock.difficulty - 1);
    }
    return lastBlock.difficulty;
  }

  /* ──────── Transaction validation ──────── */

  /**
   * Validate a transaction against a UTXO snapshot.
   * @returns {{ valid: boolean, reason?: string }}
   */
  validateTransactionInContext(tx, utxoSnapshot) {
    const snapshot = utxoSnapshot || this.getUtxoSnapshotIncludingMempool(tx.id);

    // Coinbase is always valid in context
    if (tx.isCoinbase()) {
      return { valid: true };
    }

    // Check all input UTXOs exist in the snapshot
    let inputTotal = 0;
    for (const input of tx.inputs) {
      const key = UTXOSet.key(input.txId, input.outputIndex);
      const utxo = snapshot.utxos.get(key);
      if (!utxo) {
        return { valid: false, reason: 'Referenced UTXO not found' };
      }
      inputTotal += utxo.amount;
    }

    // Outputs must not exceed inputs
    const outputTotal = tx.outputs.reduce((sum, o) => sum + o.amount, 0);
    if (outputTotal > inputTotal) {
      return { valid: false, reason: 'Outputs exceed inputs' };
    }

    // Signature check
    if (!tx.verify()) {
      return { valid: false, reason: 'Invalid signature' };
    }

    return { valid: true };
  }

  /**
   * Build a UTXO snapshot that includes the effect of mempool transactions.
   */
  getUtxoSnapshotIncludingMempool(excludeTxId = null) {
    const snapshot = this.utxoSet.clone();
    const pending = this.mempool.getPending();

    for (const tx of pending) {
      if (tx.id === excludeTxId) continue;
      tx.spendFromSnapshot(snapshot);
      snapshot.add(tx);
    }

    return snapshot;
  }

  /* ──────── Add transaction to mempool ──────── */

  addTransaction(transaction) {
    const snapshot = this.getUtxoSnapshotIncludingMempool(transaction.id);
    const result = this.validateTransactionInContext(transaction, snapshot);

    if (!result.valid) {
      throw new Error(result.reason);
    }

    this.mempool.add(transaction);
  }

  /* ──────── Mining ──────── */

  minePendingTransactions(minerAddress) {
    const difficulty = this.getDifficultyForNextBlock();
    const coinbase = Transaction.coinbase(minerAddress, MINING_REWARD);
    const pendingTxs = this.mempool.getPending();
    const transactions = [coinbase, ...pendingTxs];

    const block = new Block(
      this.chain.length,
      Date.now(),
      transactions,
      this.getLatestBlock().hash,
      0,
      difficulty,
    );
    block.mine();

    // Apply to UTXO set
    this.utxoSet.applyBlock(transactions);

    // Clear mined transactions from mempool
    const minedIds = pendingTxs.map((tx) => tx.id);
    this.mempool.removeMany(minedIds);

    this.chain.push(block);
    return block;
  }

  /* ──────── Validation ──────── */

  isChainValid() {
    for (let i = 1; i < this.chain.length; i++) {
      const current = this.chain[i];
      const previous = this.chain[i - 1];

      if (!current.isValid(previous)) return false;
    }

    // Also validate genesis
    if (this.chain.length > 0 && !this.chain[0].isValid(null)) return false;

    return true;
  }

  /* ──────── Chain replacement (P2P consensus) ──────── */

  replaceChain(newChain) {
    if (newChain.length <= this.chain.length) {
      return false;
    }

    // Validate the incoming chain
    for (let i = 1; i < newChain.length; i++) {
      if (!newChain[i].isValid(newChain[i - 1])) {
        return false;
      }
    }
    if (!newChain[0].isValid(null)) {
      return false;
    }

    // Rebuild UTXO set from the new chain
    const newUtxoSet = new UTXOSet();
    for (const block of newChain) {
      newUtxoSet.applyBlock(block.transactions);
    }

    this.chain = newChain;
    this.utxoSet = newUtxoSet;
    this.mempool.clear();
    return true;
  }

  /* ──────── Serialization ──────── */

  toJSON() {
    return {
      difficulty: this.difficulty,
      chain: this.chain.map((b) => b.toJSON()),
      utxoSet: this.utxoSet.toJSON(),
    };
  }

  static fromJSON(data, minerAddress) {
    // Create a bare blockchain then replace its state
    const bc = Object.create(Blockchain.prototype);
    bc.difficulty = data.difficulty;
    bc.mempool = new Mempool();
    bc.chain = data.chain.map((b) => Block.fromJSON(b));
    bc.utxoSet = data.utxoSet
      ? UTXOSet.fromJSON(data.utxoSet)
      : new UTXOSet();

    // If UTXO wasn't serialized or is empty, rebuild from chain
    if (bc.utxoSet.utxos.size === 0) {
      bc.utxoSet = new UTXOSet();
      for (const block of bc.chain) {
        bc.utxoSet.applyBlock(block.transactions);
      }
    }

    return bc;
  }
}

module.exports = { Blockchain };
