# productgrowth-mcp

A small, read-only [MCP](https://modelcontextprotocol.io) server for [productgrowth.in](https://productgrowth.in). It lets Claude, Cursor or any MCP client read four things from the public site:

| Tool | What you get |
|---|---|
| `today_brief` | Today's brief on Indian tech and startups: each story with its summary, why it matters for builders, the original source link and the productgrowth.in page for that story. |
| `search_productgrowth` | Search of the site's own page index (articles, tools, comparisons, numbers, prompts, resources). Only pages that are in the index come back. |
| `tool_price` | The price of a listed software tool, the vendor page it was read from and the date it was checked. Takes `slug` (`zoho-crm`) or `name` (`Zoho CRM`), as the hosted server does. |
| `numbers_lookup` | A figure from the [Numbers](https://productgrowth.in/numbers/) page (UPI volumes, card spends, inflation, AUM and similar) with its source, source link, "as of" date and how it was last verified. |

- **No login, no keys, no database, no model calls, no writes.** It makes plain `GET` requests to four public files on productgrowth.in and nothing else. A test scans the source to keep it that way.
- **Honest about gaps.** About a quarter of the tools in the directory have a recorded source and date for their price. For the rest, `tool_price` says `"verified": false` and that no source is recorded. It does not fill one in.
- **No affiliate links.** `tool_price` links to the productgrowth.in page and the vendor's own page, never to a partner link.
- Files are kept in memory for 10 minutes, so a chatty client does not hammer the site.
- Node 18.17 or later. MIT licence.

## Use it without installing: the hosted server

The same four tools run on our own server at **`https://productgrowth.in/mcp`** (streamable HTTP). **No key is needed** to connect, list the tools or call them. It is listed in the [Official MCP Registry](https://registry.modelcontextprotocol.io) as `in.productgrowth/productgrowth`.

**[Add to Cursor](https://cursor.com/install-mcp?name=productgrowth&config=eyJ1cmwiOiJodHRwczovL3Byb2R1Y3Rncm93dGguaW4vbWNwIn0%3D)** · **[Add to VS Code](https://vscode.dev/redirect?url=vscode%3Amcp%2Finstall%3F%257B%2522name%2522%253A%2522productgrowth%2522%252C%2522type%2522%253A%2522http%2522%252C%2522url%2522%253A%2522https%253A%252F%252Fproductgrowth.in%252Fmcp%2522%257D)** · **[Download the Skill](https://productgrowth.in/for-ai/productgrowth-skill.zip)** (more on the buttons: [productgrowth.in/for-ai/](https://productgrowth.in/for-ai/#mcp))

Claude Code:

```sh
claude mcp add --transport http productgrowth https://productgrowth.in/mcp
```

- **Cursor** by hand (`~/.cursor/mcp.json`): `{ "mcpServers": { "productgrowth": { "url": "https://productgrowth.in/mcp" } } }`
- **Claude.ai and Claude Desktop:** Settings → Connectors → Add custom connector → name `productgrowth`, URL `https://productgrowth.in/mcp`, login fields empty.
- **ChatGPT:** Settings → Apps & Connectors → Advanced settings → Developer mode on → create a connector with the same URL and "No authentication".
- **The Skill** (`oss/productgrowth-skill/`, or the zip above) tells Claude when to use these tools, how to read the public files when the server is not connected, and to cite the page and date. Claude Code: unzip into `~/.claude/skills/`.

### Three things to try first

Each uses a tool that needs no key. Paste the line into your assistant:

- **Before you buy:** "Before we buy Cursor for our team in India: what does it cost, where did you get that price and on what date? Use productgrowth." (`tool_price`; a price with no vendor page and date comes back marked unverified.)
- **In your editor:** "What happened in Indian tech today? Give me the three stories that matter most to a SaaS founder, each with its source link." (`today_brief`)
- **Check a number:** "How many UPI transactions were there in October 2026? Give me the source, the link and the date." (`numbers_lookup`; when no headline figure matches, the answer says so and gives the Numbers page.)

If a tool that needs a key is called without one, the answer says which key and where to make it.

The hosted server has a few more tools than this package:

| Tool | Key | Limit |
|---|---|---|
| `today_brief`, `numbers_lookup`, `search_productgrowth` (add `"section": "compare"` for "X vs Y" pages), `tool_price` | none | 60 calls a minute per address |
| `ask_kriya`: Kriyā, our advisor for Indian founders, answers one question with India sources | none for **5 free answers a day** per address; then a free Kriyā key (`kriya_…`) | 30 an hour with the key (10 a day free, then credits) |
| `find_tools`, `compare_tools`, `price_changes` and a fuller `tool_price` (₹ price we checked, free plan, India fit, score) | the free "Key for AI agents" (`pgai_…`) | 100 calls a day |

Both keys are free at [productgrowth.in/account/](https://productgrowth.in/account/) (Products). Send one as `Authorization: Bearer <key>`; to send both, put the second in `X-Api-Key`. The hosted server keeps one log row per session and per tool call (tool name, which kind of key, the client's software name) and no IP address, key or question.

## Install

```sh
npx -y productgrowth-mcp        # waits for an MCP client on stdin; Ctrl-C to stop
```

Or from a clone:

```sh
git clone https://github.com/product-growth-ai/productgrowth-mcp && cd productgrowth-mcp
npm install
node bin/productgrowth-mcp.js
```

In the configs below, `"command": "npx", "args": ["-y", "productgrowth-mcp"]` runs the published package. From a clone use `"command": "node", "args": ["/full/path/to/productgrowth-mcp/bin/productgrowth-mcp.js"]`.

### Claude Desktop

Settings → Developer → Edit config, then add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "productgrowth": {
      "command": "npx",
      "args": ["-y", "productgrowth-mcp"]
    }
  }
}
```

Restart Claude Desktop. (The Kriyā server, which needs a key, is a separate package: `oss/kriya-mcp/`.)

### Claude Code

```sh
claude mcp add productgrowth -- npx -y productgrowth-mcp
```

Then `/mcp` inside Claude Code should list `productgrowth` as connected with four tools. Add `--scope user` to have it in every project.

### Cursor

Add to `~/.cursor/mcp.json` (all projects) or `.cursor/mcp.json` (one project):

```json
{
  "mcpServers": {
    "productgrowth": {
      "command": "npx",
      "args": ["-y", "productgrowth-mcp"]
    }
  }
}
```

## Try it

Ask your assistant:

- "What are today's stories on productgrowth.in?"
- "Search productgrowth.in for UPI autopay."
- "What does Cursor cost, and where is that from?"
- "How many UPI transactions a month, and as of when?"

### What `tool_price` returns

```json
{
  "found": true,
  "name": "Cursor",
  "page_url": "https://productgrowth.in/tools/ai-llm/cursor/",
  "plans": [{ "name": "Plus", "price": "$8", "unit": "per month", "source_url": "https://cursor.com/pricing", "checked_at": "2026-10-29" }],
  "verified": true,
  "source_url": "https://cursor.com/pricing",
  "checked_at": "2026-10-29"
}
```

(trimmed). When no source is recorded: `"verified": false, "source_url": null, "checked_at": null` and a `note` saying so.

## The same data over plain HTTP

No MCP client? The API answers the same questions as JSON, and the first call needs no key: `curl "https://productgrowth.in/api/v1/tools/zoho-crm"`. Docs, limits and the changelog: [productgrowth.in/api/](https://productgrowth.in/api/).

## Settings

| Variable | What it does |
|---|---|
| `KRIYA_MCP_BASE` | Where to read the four files from. Default `https://productgrowth.in`. The tests point it at a local fixture server. Links in answers always point at productgrowth.in. |

## Tests

```sh
npm test
```

Offline, no keys. They start the real server over stdio and talk to it with the MCP client. Where the folder sits inside the site repo, they also run every tool in `tools.json` and every search index. Each rule has a negative control: a search that returns a page not in the index fails, a price with an invented date fails, and the source scan is shown to catch a `POST`, a key and a database import.

## Data

`today_brief` reads `/.netlify/functions/news-data?view=today`, `search_productgrowth` reads `/search/<section>.json`, and `tool_price` reads `/tools.json` and `numbers_lookup` reads `/numbers/data/numbers.json`. All four are public. Figures marked `live: true` are interpolated between releases; the source link has the published number. Stories keep the source they were stored with; check the original before you rely on a figure.

MIT licence.
