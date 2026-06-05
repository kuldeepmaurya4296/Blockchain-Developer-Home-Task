const crypto = require('node:crypto');

/**
 * Compute SHA-256 hex digest of a string.
 * @param {string} data
 * @returns {string} 64-char lowercase hex
 */
function sha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

/**
 * Hash a JS object by JSON-stringifying it (key order matters).
 * @param {object} obj
 * @returns {string} 64-char hex
 */
function hashObject(obj) {
  return sha256(JSON.stringify(obj));
}

/**
 * Check whether a hex hash has at least `difficulty` leading zeros.
 * @param {string} hash
 * @param {number} difficulty
 * @returns {boolean}
 */
function meetsDifficulty(hash, difficulty) {
  const prefix = '0'.repeat(difficulty);
  return hash.startsWith(prefix);
}

module.exports = { sha256, hashObject, meetsDifficulty };
