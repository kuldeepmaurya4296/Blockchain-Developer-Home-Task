const crypto = require('node:crypto');
const { sha256 } = require('./hash');

/**
 * Generate an ECDSA secp256k1 key pair in PEM format.
 * @returns {{ publicKey: string, privateKey: string }}
 */
function generateKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
    namedCurve: 'secp256k1',
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return { publicKey, privateKey };
}

/**
 * Sign data with a private key (ECDSA SHA-256).
 * @param {string} privateKey  PEM private key
 * @param {string} data        payload to sign
 * @returns {string}           hex-encoded signature
 */
function signData(privateKey, data) {
  const sig = crypto.sign('sha256', Buffer.from(data), privateKey);
  return sig.toString('hex');
}

/**
 * Verify an ECDSA signature.
 * @param {string} publicKey   PEM public key
 * @param {string} data        original payload
 * @param {string} signature   hex-encoded signature
 * @returns {boolean}
 */
function verifySignature(publicKey, data, signature) {
  try {
    return crypto.verify(
      'sha256',
      Buffer.from(data),
      publicKey,
      Buffer.from(signature, 'hex'),
    );
  } catch {
    return false;
  }
}

/**
 * Derive a short address (16-char hex) from a public key.
 * @param {string} publicKey  PEM public key
 * @returns {string}          16-char hex fingerprint
 */
function publicKeyFingerprint(publicKey) {
  return sha256(publicKey).substring(0, 16);
}

module.exports = { generateKeyPair, signData, verifySignature, publicKeyFingerprint };
