#!/usr/bin/env node
'use strict';

const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { createServer } = require('../src/server');

createServer().connect(new StdioServerTransport()).catch((e) => {
  // stdout is the protocol channel; errors go to stderr.
  console.error('productgrowth-mcp could not start:', e && e.message || e);
  process.exit(1);
});
