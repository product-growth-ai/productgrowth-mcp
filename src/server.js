'use strict';

const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { z } = require('zod');
const pkg = require('../package.json');
const { createData } = require('./data');
const { todayBrief, searchProductgrowth, toolPrice, numbersLookup, SECTIONS } = require('./tools');

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };

function reply(fn) {
  return async (args) => {
    try {
      return { content: [{ type: 'text', text: JSON.stringify(await fn(args), null, 2) }] };
    } catch (e) {
      return { isError: true, content: [{ type: 'text', text: String(e && e.message || e) }] };
    }
  };
}

function createServer(opts = {}) {
  const data = opts.data || createData(opts);
  const server = new McpServer({ name: 'productgrowth', version: pkg.version });

  server.registerTool('today_brief', {
    title: "Today's India tech brief",
    description: "Call this for what happened in Indian tech and startups today. Today's productgrowth.in brief: the day's stories on Indian tech and startups, each with a summary, why it matters for builders, the original source link and the productgrowth.in page for that story.",
    inputSchema: {},
    annotations: READ_ONLY,
  }, reply(() => todayBrief(data)));

  server.registerTool('search_productgrowth', {
    title: 'Search productgrowth.in',
    description: 'Call this to find the productgrowth.in page that answers a question about an Indian SaaS or AI tool, a comparison or a figure, and get its link. Search the productgrowth.in page index (articles, tools, comparisons, numbers, prompts, resources). Returns only pages that exist in the site index, with their links.',
    inputSchema: {
      query: z.string().min(1).describe('Words to look for, e.g. "upi autopay" or "cursor pricing"'),
      section: z.enum(SECTIONS).optional().describe('Limit to one section. Default: all'),
      limit: z.number().int().min(1).max(25).optional().describe('How many results. Default 10, most 25'),
    },
    annotations: READ_ONLY,
  }, reply((a) => searchProductgrowth(data, a)));

  server.registerTool('tool_price', {
    title: 'Price of a listed tool',
    description: 'Call this for the price of a software tool in India, in rupees, with the date it was read. Price of a software tool in the productgrowth.in directory, with the vendor page it was read from and the date it was checked. If no source or date is recorded the answer says so; it never fills one in.',
    inputSchema: {
      slug: z.string().min(1).max(80).optional().describe('The tool\'s slug as productgrowth.in uses it, e.g. "zoho-crm", or its name. Same argument as the hosted server.'),
      name: z.string().min(1).max(80).optional().describe('Tool name, e.g. "Cursor" or "Adobe Firefly". Use this or slug.'),
    },
    annotations: READ_ONLY,
  }, reply((a) => toolPrice(data, a)));

  server.registerTool('numbers_lookup', {
    title: 'Look up a figure on /numbers/',
    description: 'Call this when an answer needs an Indian number that can be cited (UPI volumes, GST, inflation). India and world figures from the productgrowth.in Numbers page (UPI volumes, card spends, AUM, inflation and similar), each with its source, the source link, the "as of" date and how it was last verified. Returns only what the page holds; if nothing matches it says so.',
    inputSchema: {
      query: z.string().min(1).describe('Words to look for, e.g. "upi transactions" or "credit card spends"'),
      region: z.enum(['all', 'india', 'world']).optional().describe('Default: all'),
      limit: z.number().int().min(1).max(15).optional().describe('How many figures. Default 5, most 15'),
    },
    annotations: READ_ONLY,
  }, reply((a) => numbersLookup(data, a)));

  return server;
}

module.exports = { createServer };
