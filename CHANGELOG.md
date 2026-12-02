# Changelog

## 0.3.0 (2 December 2026)

- Every tool description now starts with when to call it ("Call this for the price of a software tool in India, in rupees, with the date it was read"), so an assistant picks the right tool.

## 0.2.0 (26 November 2026)

- `tool_price` takes `slug` (for example `zoho-crm`), the same argument as the hosted server at `https://productgrowth.in/mcp`. `name` still works.
- `numbers_lookup` is the fourth tool: figures from the Numbers page with source, link and "as of" date.
- `tool_price` says first whether the price is verified (read on the vendor's page on a stated day) or unverified.
- `package.json` carries `mcpName` (`in.productgrowth/productgrowth`) for the MCP Registry, and `server.json` ships in the package.

## 0.1.0 (October 2026)

- First version: `today_brief`, `search_productgrowth`, `tool_price`. Read only, no keys.
