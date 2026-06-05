const { hashObject, meetsDifficulty } = require('../crypto/hash');
const { MerkleTree } = require('./MerkleTree');
const { Transaction } = require('./Transaction');

/**
 * A block in the blockchain.
 */
class Block {
  constructor(
    index,
    timestamp,
    transactions,
    previousHash,
    nonce = 0,
    difficulty = 2,
    hash = null,
  ) {
    this.index = index;
    this.timestamp = timestamp;
    this.transactions = transactions;
    this.previousHash = previousHash;
    this.nonce = nonce;
    this.difficulty = difficulty;
    this.merkleRoot = this.computeMerkleRoot();
    this.hash = hash || this.calculateHash();
  }

  /**
   * Compute the Merkle root of all transaction IDs in this block.
   */
  computeMerkleRoot() {
    const txIds = this.transactions.map((tx) => tx.id);
    const tree = new MerkleTree(txIds);
    return tree.root;
  }

  /**
   * Deterministic block hash from header fields (excludes transactions body).
   */
  calculateHash() {
    return hashObject({
      index: this.index,
      timestamp: this.timestamp,
      previousHash: this.previousHash,
      nonce: this.nonce,
      difficulty: this.difficulty,
      merkleRoot: this.merkleRoot,
    });
  }

  /**
   * Proof-of-Work: increment nonce until hash meets difficulty target.
   */
  mine() {
    this.merkleRoot = this.computeMerkleRoot();
    this.hash = this.calculateHash();

    while (!meetsDifficulty(this.hash, this.difficulty)) {
      this.nonce++;
      this.hash = this.calculateHash();
    }
  }

  /**
   * Validate this block.
   * @param {Block|null} previousBlock  the preceding block (null for genesis)
   * @returns {boolean}
   */
  isValid(previousBlock) {
    // Merkle root must match recomputed value
    const expectedMerkle = this.computeMerkleRoot();
    if (this.merkleRoot !== expectedMerkle) return false;

    // Hash must match recalculated hash
    if (this.hash !== this.calculateHash()) return false;

    // PoW must be satisfied
    if (!meetsDifficulty(this.hash, this.difficulty)) return false;

    // Previous hash link (skip for genesis)
    if (previousBlock && this.previousHash !== previousBlock.hash) return false;

    return true;
  }

  /* ──────── Serialization ──────── */

  toJSON() {
    return {
      index: this.index,
      timestamp: this.timestamp,
      transactions: this.transactions.map((tx) => tx.toJSON()),
      previousHash: this.previousHash,
      nonce: this.nonce,
      difficulty: this.difficulty,
      merkleRoot: this.merkleRoot,
      hash: this.hash,
    };
  }

  static fromJSON(data) {
    const txs = data.transactions.map((t) => Transaction.fromJSON(t));
    const block = new Block(
      data.index,
      data.timestamp,
      txs,
      data.previousHash,
      data.nonce,
      data.difficulty,
      data.hash,
    );
    block.merkleRoot = data.merkleRoot;
    return block;
  }
}

/**
 * Create the genesis block (index 0, previousHash "0").
 * @param {Transaction} coinbaseTx
 * @param {number}      difficulty
 * @returns {Block}
 */
function createGenesisBlock(coinbaseTx, difficulty = 2) {
  const block = new Block(0, Date.now(), [coinbaseTx], '0', 0, difficulty);
  block.mine();
  return block;
}

module.exports = { Block, createGenesisBlock };
