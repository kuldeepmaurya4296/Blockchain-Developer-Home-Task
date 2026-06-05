const { sha256 } = require('../crypto/hash');

/**
 * Binary Merkle tree over string leaves.
 * Odd leaf counts are handled by duplicating the last leaf.
 */
class MerkleTree {
  /**
   * @param {string[]} leaves  raw leaf values (e.g. transaction IDs)
   */
  constructor(leaves = []) {
    this.leaves = leaves;
    this.layers = [];
    this.root = null;

    if (leaves.length === 0) {
      return;
    }

    // Hash every leaf
    let currentLayer = leaves.map((l) => sha256(l));
    this.layers.push(currentLayer);

    // Build tree bottom-up
    while (currentLayer.length > 1) {
      const nextLayer = [];
      for (let i = 0; i < currentLayer.length; i += 2) {
        const left = currentLayer[i];
        // Duplicate last element when odd
        const right = i + 1 < currentLayer.length ? currentLayer[i + 1] : left;
        nextLayer.push(sha256(left + right));
      }
      this.layers.push(nextLayer);
      currentLayer = nextLayer;
    }

    this.root = currentLayer[0];
  }

  /**
   * Generate a Merkle proof (array of { hash, direction }) for the leaf at `index`.
   * @param {number} index
   * @returns {Array|null}
   */
  getProof(index) {
    if (index < 0 || index >= this.leaves.length) {
      return null;
    }

    const proof = [];
    let idx = index;

    for (let i = 0; i < this.layers.length - 1; i++) {
      const layer = this.layers[i];
      const isRight = idx % 2 === 1;
      const siblingIdx = isRight ? idx - 1 : idx + 1;

      if (siblingIdx < layer.length) {
        proof.push({
          hash: layer[siblingIdx],
          direction: isRight ? 'left' : 'right',
        });
      } else {
        // Duplicate (odd leaf)
        proof.push({
          hash: layer[idx],
          direction: 'right',
        });
      }

      idx = Math.floor(idx / 2);
    }

    return proof;
  }

  /**
   * Verify a Merkle proof.
   * @param {string} leaf     raw leaf value
   * @param {Array}  proof    array of { hash, direction }
   * @param {string} root     expected root hash
   * @returns {boolean}
   */
  static verify(leaf, proof, root) {
    let hash = sha256(leaf);

    for (const step of proof) {
      if (step.direction === 'left') {
        hash = sha256(step.hash + hash);
      } else {
        hash = sha256(hash + step.hash);
      }
    }

    return hash === root;
  }
}

module.exports = { MerkleTree };
