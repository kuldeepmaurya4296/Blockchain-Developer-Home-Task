const { generateKeyPair, publicKeyFingerprint } = require('../crypto/keyPair');
const { Transaction } = require('./Transaction');

/**
 * A wallet holds a key pair and can create + sign transactions.
 */
class Wallet {
  /**
   * @param {object|null} keyPair  { publicKey, privateKey } or null to generate
   */
  constructor(keyPair = null) {
    this.keyPair = keyPair || generateKeyPair();
    this.address = publicKeyFingerprint(this.keyPair.publicKey);
  }

  /**
   * Create and sign a transaction sending `amount` to `recipientAddress`.
   * @param {string} recipientAddress
   * @param {number} amount
   * @param {Array}  utxos  available UTXOs for this wallet
   * @returns {Transaction}
   */
  createTransaction(recipientAddress, amount, utxos) {
    const tx = Transaction.create(
      this.address,
      recipientAddress,
      amount,
      utxos,
      this.address,
    );
    tx.sign(this.keyPair.privateKey, this.keyPair.publicKey);
    return tx;
  }

  /**
   * Return the PEM-encoded public key.
   */
  getPublicKey() {
    return this.keyPair.publicKey;
  }
}

module.exports = { Wallet };
