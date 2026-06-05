const { hashObject } = require('../crypto/hash');
const { signData, verifySignature } = require('../crypto/keyPair');
const { COINBASE_TX_ID } = require('../config');

/**
 * UTXO-model transaction.
 */
class Transaction {
  /**
   * @param {Array}  inputs     [{ txId, outputIndex, signature? }]
   * @param {Array}  outputs    [{ address, amount }]
   * @param {number} timestamp
   */
  constructor(inputs = [], outputs = [], timestamp = Date.now()) {
    this.inputs = inputs;
    this.outputs = outputs;
    this.timestamp = timestamp;
    this.signatures = {};
    this.id = this.calculateId();
  }

  /* ──────── Static factories ──────── */

  /**
   * Create a coinbase (mining-reward) transaction.
   */
  static coinbase(recipientAddress, amount, timestamp = Date.now()) {
    const tx = new Transaction(
      [{ txId: COINBASE_TX_ID, outputIndex: 0, signature: null }],
      [{ address: recipientAddress, amount }],
      timestamp,
    );
    return tx;
  }

  /**
   * Create a transfer transaction from available UTXOs.
   * @param {string} senderAddress
   * @param {string} recipientAddress
   * @param {number} amount
   * @param {Array}  utxos   available UTXOs [{ txId, outputIndex, address, amount }]
   * @param {string} changeAddress
   */
  static create(senderAddress, recipientAddress, amount, utxos, changeAddress) {
    let total = 0;
    const inputs = [];

    for (const utxo of utxos) {
      total += utxo.amount;
      inputs.push({ txId: utxo.txId, outputIndex: utxo.outputIndex, signature: null });
      if (total >= amount) break;
    }

    if (total < amount) {
      throw new Error('Insufficient balance');
    }

    const outputs = [{ address: recipientAddress, amount }];
    const change = total - amount;
    if (change > 0) {
      outputs.push({ address: changeAddress, amount: change });
    }

    const tx = new Transaction(inputs, outputs);
    return tx;
  }

  /* ──────── Instance methods ──────── */

  /**
   * Deterministic transaction ID based on content.
   */
  calculateId() {
    return hashObject({
      inputs: this.inputs,
      outputs: this.outputs,
      timestamp: this.timestamp,
    });
  }

  /**
   * Build the string payload that gets signed for a given input.
   */
  getSigningPayload(inputIndex) {
    const input = this.inputs[inputIndex];
    return JSON.stringify({
      txId: input.txId,
      outputIndex: input.outputIndex,
      outputs: this.outputs,
    });
  }

  /**
   * Sign every input with the given private key.
   */
  sign(privateKey, publicKey) {
    if (this.isCoinbase()) {
      throw new Error('Cannot sign coinbase');
    }

    for (let i = 0; i < this.inputs.length; i++) {
      const payload = this.getSigningPayload(i);
      this.signatures[i] = signData(privateKey, payload);
    }
    this.signatures._publicKey = publicKey;
  }

  /**
   * Verify all input signatures.
   */
  verify() {
    if (this.isCoinbase()) return true;

    const publicKey = this.signatures._publicKey;
    if (!publicKey) return false;

    for (let i = 0; i < this.inputs.length; i++) {
      const payload = this.getSigningPayload(i);
      const sig = this.signatures[i];
      if (!sig || !verifySignature(publicKey, payload, sig)) {
        return false;
      }
    }
    return true;
  }

  /**
   * Is this a coinbase (mining-reward) transaction?
   */
  isCoinbase() {
    return this.inputs.length === 1 && this.inputs[0].txId === COINBASE_TX_ID;
  }

  /**
   * Validate and spend inputs from a UTXO snapshot.
   * Throws if any referenced UTXO is missing.
   */
  spendFromSnapshot(utxoSnapshot) {
    if (this.isCoinbase()) return;

    for (const input of this.inputs) {
      const key = `${input.txId}:${input.outputIndex}`;
      if (!utxoSnapshot.utxos.has(key)) {
        throw new Error('Referenced UTXO not found');
      }
    }
    utxoSnapshot.spend(this);
  }

  /* ──────── Serialization ──────── */

  toJSON() {
    return {
      id: this.id,
      inputs: this.inputs,
      outputs: this.outputs,
      timestamp: this.timestamp,
      signatures: this.signatures,
    };
  }

  static fromJSON(data) {
    const tx = new Transaction(data.inputs, data.outputs, data.timestamp);
    tx.id = data.id;
    tx.signatures = data.signatures || {};
    return tx;
  }
}

module.exports = { Transaction };
