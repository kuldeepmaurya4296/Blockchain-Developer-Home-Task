const http = require('node:http');
const WebSocket = require('ws');
const { Block } = require('../core/Block');
const { Transaction } = require('../core/Transaction');

/**
 * Peer-to-peer WebSocket server for blockchain synchronization.
 */
class P2PServer {
  /**
   * @param {Blockchain} blockchain
   * @param {number}     port
   */
  constructor(blockchain, port) {
    this.blockchain = blockchain;
    this.port = port;
    this.sockets = [];
    this.server = null;
  }

  /**
   * Start listening for incoming WebSocket connections.
   * Uses an explicit HTTP server so we can force-close connections on shutdown
   * (Node.js 18+ http.Server.close() waits for all connections to end).
   * @returns {P2PServer} this
   */
  listen() {
    const httpServer = http.createServer();
    this.server = new WebSocket.Server({ server: httpServer });

    this.server.on('connection', (socket) => {
      this.connectSocket(socket);
    });

    // Override close for clean shutdown —
    // ws with { server } mode does NOT close the HTTP server or terminate clients.
    const wsServer = this.server;
    const origClose = this.server.close.bind(this.server);
    this.server.close = (cb) => {
      // 1. Terminate all ws-tracked clients (server-side sockets)
      for (const client of wsServer.clients) {
        client.terminate();
      }
      // 2. Terminate any outgoing connections we opened via connectToPeer
      for (const s of this.sockets) {
        try { s.terminate(); } catch { /* already closed */ }
      }
      this.sockets = [];

      // 3. Let ws clean up its listeners / internal state
      origClose(() => {});

      // 4. Force-close lingering HTTP connections (Node 18.2+)
      if (typeof httpServer.closeAllConnections === 'function') {
        httpServer.closeAllConnections();
      }

      // 5. Close the HTTP server; callback fires once server is fully shut down
      httpServer.close(() => {
        if (cb) cb();
      });
    };

    httpServer.listen(this.port);
    return this;
  }

  /**
   * Register a socket: track it, set up message handling.
   */
  connectSocket(socket) {
    this.sockets.push(socket);

    socket.on('message', (raw) => {
      try {
        const data = JSON.parse(raw.toString());
        this.handleMessage(socket, data);
      } catch {
        /* ignore malformed messages */
      }
    });

    socket.on('close', () => {
      this.sockets = this.sockets.filter((s) => s !== socket);
    });

    // Send our current chain to the new peer
    this.sendChain(socket);
  }

  /**
   * Connect to a remote peer.
   */
  connectToPeer(host, port) {
    const url = `ws://${host}:${port}`;
    const socket = new WebSocket(url);

    socket.on('open', () => {
      this.connectSocket(socket);
    });

    socket.on('error', () => {
      /* ignore connection errors */
    });
  }

  /**
   * Handle incoming messages.
   */
  handleMessage(socket, data) {
    if (data.type === 'CHAIN') {
      try {
        const newChain = data.data.map((b) => Block.fromJSON(b));
        this.blockchain.replaceChain(newChain);
      } catch {
        /* ignore invalid chains */
      }
    }

    if (data.type === 'TRANSACTION') {
      try {
        const tx = Transaction.fromJSON(data.data);
        this.blockchain.addTransaction(tx);
      } catch {
        /* ignore invalid transactions */
      }
    }
  }

  /**
   * Broadcast data to all connected sockets.
   */
  broadcast(data) {
    const msg = JSON.stringify(data);
    for (const socket of this.sockets) {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(msg);
      }
    }
  }

  /**
   * Broadcast a transaction to all peers.
   */
  broadcastTransaction(transaction) {
    this.broadcast({
      type: 'TRANSACTION',
      data: transaction.toJSON(),
    });
  }

  /**
   * Broadcast the full chain to all peers.
   */
  broadcastChain() {
    this.broadcast({
      type: 'CHAIN',
      data: this.blockchain.chain.map((b) => b.toJSON()),
    });
  }

  /**
   * Send the full chain to a specific socket.
   */
  sendChain(socket) {
    const msg = JSON.stringify({
      type: 'CHAIN',
      data: this.blockchain.chain.map((b) => b.toJSON()),
    });
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(msg);
    }
  }
}

module.exports = { P2PServer };
