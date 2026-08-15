# adpulse-mcp-server

A [Model Context Protocol](https://modelcontextprotocol.io) (MCP) server that gives an AI
assistant **read-only** access to an [AdPulse](https://github.com/) ad-click & lead analytics
Supabase database — campaigns, ads, events and leads.

MCP is the standard that lets tools like Claude Desktop, Claude Code, or Cursor connect to
external data sources through a small local "server" process. This one exposes your AdPulse
Postgres data as a fixed set of tools the AI can call.

## Why "protected"

This server is intentionally **read-only**: every tool below runs a `select` or calls a
`stable` (read-only) Postgres RPC. There are **no** insert/update/delete tools defined anywhere
in the code, so the connected AI can query and analyze your ad/lead data but has no way to
change it, no matter what it's asked to do. Sensitive lead contact fields (name/email/phone)
are also withheld by default (see `list_leads` below).

## Tools exposed

| Tool | Description |
|---|---|
| `list_campaigns` | List campaigns, optional `status` / `platform` filters |
| `list_ads` | List ads, optional `campaign_id` / `status` filters |
| `get_overview_stats` | Impressions, clicks, leads, conversions, lead value for a date range |
| `get_daily_series` | Day-by-day impressions/clicks/leads for a date range |
| `get_campaign_performance` | Per-campaign impressions/clicks/leads for a date range |
| `get_ad_performance` | Per-ad impressions/clicks/leads within a campaign |
| `list_leads` | List leads (contact fields hidden unless `include_contact: true`) |

## Setup

### 1. Install and build

```bash
git clone https://github.com/<your-username>/adpulse-mcp-server.git
cd adpulse-mcp-server
npm install
npm run build
```

### 2. Configure credentials

```bash
cp .env.example .env
```

Fill in `.env` with your Supabase project's URL and API key (Project Settings → API in the
Supabase dashboard):

```
SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
SUPABASE_KEY=your-anon-public-key
```

Prefer the **anon key** — Postgres Row Level Security (already enabled on every AdPulse table)
still applies, so the server can only see rows the corresponding user/policy allows. See
[Security](#security) below before using the service-role key instead.

### 3. Point an MCP client at it

The server speaks MCP over stdio, so any MCP-compatible client launches it as a subprocess.

**Claude Code** (from the AdPulse project directory, or anywhere):

```bash
claude mcp add adpulse -- node /absolute/path/to/adpulse-mcp-server/dist/index.js
```

Claude Code will prompt for env vars, or you can rely on the `.env` file in the server directory
(loaded automatically via `dotenv`).

**Claude Desktop** — edit your config file
(`~/Library/Application Support/Claude/claude_desktop_config.json` on macOS,
`%APPDATA%\Claude\claude_desktop_config.json` on Windows) and add:

```json
{
  "mcpServers": {
    "adpulse": {
      "command": "node",
      "args": ["/absolute/path/to/adpulse-mcp-server/dist/index.js"],
      "env": {
        "SUPABASE_URL": "https://xxxxxxxxxxxx.supabase.co",
        "SUPABASE_KEY": "your-anon-public-key"
      }
    }
  }
}
```

Restart Claude Desktop afterwards. The AdPulse tools will then show up in the tool/attachment
picker for any conversation.

**Cursor / other MCP clients** — the pattern is the same: register a stdio server with
`command: node`, `args: [".../dist/index.js"]`, and the two env vars above.

### 4. Use it

Once connected, just ask in plain language, e.g.:

- "What were our clicks and leads for the last 7 days?"
- "Which campaign has the best click-through rate this month?"
- "List all converted leads from the Meta campaigns."

The assistant will call the relevant tool(s) automatically.

## Development

```bash
npm run dev    # run directly from src/ with tsx, no build step
npm run build  # compile TypeScript -> dist/
npm start      # run the compiled server
```

## Security

- Never commit `.env` — it's already in `.gitignore`.
- Using the **anon key** is strongly recommended: RLS policies on `campaigns`, `ads`, `events`
  and `leads` restrict rows to the caller's own org, so a leaked key is far less damaging.
- The **service-role key** bypasses RLS entirely. Only use it if you understand that this
  server would then be able to read *every* org's data, and keep it at least as secret as a
  database password.
- This server has no write tools. If you extend it, keep destructive/mutating operations out,
  or gate them behind an explicit opt-in and human confirmation.

## License

MIT
