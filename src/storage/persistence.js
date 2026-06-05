const fs = require('node:fs/promises');
const { Blockchain } = require('../core/Blockchain');

/**
 * Save blockchain state to a JSON file.
 * @param {string}     filePath
 * @param {Blockchain} blockchain
 */
async function saveChain(filePath, blockchain) {
  const json = JSON.stringify(blockchain.toJSON(), null, 2);
  await fs.writeFile(filePath, json, 'utf-8');
}

/**
 * Load blockchain state from a JSON file.
 * @param {string} filePath
 * @param {string} minerAddress
 * @returns {Blockchain}
 */
async function loadChain(filePath, minerAddress) {
  const raw = await fs.readFile(filePath, 'utf-8');
  const data = JSON.parse(raw);
  return Blockchain.fromJSON(data, minerAddress);
}

module.exports = { saveChain, loadChain };
