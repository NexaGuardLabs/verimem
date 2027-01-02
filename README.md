![VeriMem Banner](assets/social-preview.svg)

# VeriMem

**The Free, Self-Hosted, Contract-Verified Universal AI Memory Layer.**

VeriMem is an MIT-licensed, zero-cost AI memory infrastructure powered by single-file SQLite + FTS5, strict Zod contract verification, and native **MCP** + **REST** interfaces. Works seamlessly with **Antigravity**, **Claude Desktop**, **Cursor**, **Windsurf**, **OpenAI**, **Gemini**, **Ollama**, and **WhatsApp bots**.

## Feature Matrix

| Feature | VeriMem |
| :--- | :--- |
| **Storage Engine** | Single-file SQLite (WAL mode) + FTS5 full-text search |
| **Hybrid Ranking** | BM25 relevance + Importance (1–5) + Recency decay |
| **Interfaces** | Native Stdio MCP Server + Express REST API (`/v1/memory/*`) |
| **Contract Safety** | Strict Zod schemas, `Result<T, E>` (no unhandled throws), `tsc` strict mode |
| **Deduplication** | Automatic SHA-256 `(userId, agentId, contentHash)` deduplication |
| **Privacy & Compliance** | Optional `REDACT_PII=true` masking, TTL auto-expiry, GDPR JSON export |
| **Verification** | Unit tests (`MemStore` + `FixedClock`), `fast-check` property fuzzing, `supertest` |
| **Cost** | **$0/month** self-hosted |

---

## VeriMem vs. Mem0 vs. Cognee

| Capability | **VeriMem** | Mem0 (Self-Hosted / Cloud) | Cognee |
| :--- | :--- | :--- | :--- |
| **Monthly Cost** | **\$0/mo** (100% local) | Paid cloud or infra-heavy self-host | Infra-heavy self-host |
| **Storage Footprint** | **Single-file SQLite + FTS5** | Vector DB + Graph DB + Redis | Vector DB + Graph DB + LLM calls |
| **Docker Required** | **Zero Docker** (`npx -y verimem mcp`) | Docker Compose stack | Docker + external services |
| **License** | **MIT** | Apache 2.0 (Cloud features gated) | Apache 2.0 |
| **Contract Safety** | **Strict Zod + `Result<T, E>` + Property Fuzzing** | Runtime exceptions | Runtime exceptions |

---

## Zero-Clone `npx` Quick Start

**Requirements:** Node.js `>=22.12.0` (Node 20 is no longer supported).

Run VeriMem instantly via `npx` without cloning:

```bash
# Start the stdio MCP server (4 tools)
npx -y verimem mcp

# Start the REST API server (default PORT=3456)
npx -y verimem serve

# Remove expired and soft-deleted memory rows
npx -y verimem purge
```

### 1-Click MCP Configuration

**Antigravity / Claude Desktop / Cursor (`mcp_config.json` / `claude_desktop_config.json` / `.cursor/mcp.json`):**

```json
{
  "mcpServers": {
    "verimem": {
      "command": "npx",
      "args": ["-y", "verimem", "mcp"],
      "env": {
        "REDACT_PII": "true"
      }
    }
  }
}
```

**VS Code (`.vscode/mcp.json`):**

```json
{
  "servers": {
    "verimem": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "verimem", "mcp"],
      "env": {
        "REDACT_PII": "true"
      }
    }
  }
}
```

---

## 60-Second Local Setup (From Source)

> **Security defaults:** VeriMem binds to `127.0.0.1` by default and disables CORS unless `CORS_ORIGIN` is set. Binding to any non-loopback `HOST` (such as `0.0.0.0` in Docker) requires `VERIMEM_API_KEY`.

### Windows (PowerShell)
```powershell
git clone https://github.com/NexaGuardLabs/verimem.git
Set-Location verimem
Copy-Item .env.example .env
npm install
npm run verify
npm run build
npm start
```

### macOS / Linux (Bash)
```bash
git clone https://github.com/NexaGuardLabs/verimem.git
cd verimem
cp .env.example .env
npm install
npm run verify
npm run build
npm start
```

### CLI Commands

The `verimem` CLI ships three commands:

| Command | Description |
| :--- | :--- |
| `verimem serve` | Start the REST API server (default `127.0.0.1:3456`) |
| `verimem mcp` | Start the stdio MCP server (`memory_save`, `memory_recall`, `memory_forget`, `memory_stats`) |
| `verimem purge` | Delete expired and soft-deleted memory rows |

All store/recall operations go through the MCP tools or the REST API below — there is no `verimem store` CLI command.

---

## MCP Configuration (`mcp_config.json`)

Add VeriMem to **Antigravity**, **Claude Desktop**, **Cursor**, or **Windsurf**:

```json
{
  "mcpServers": {
    "verimem": {
      "command": "node",
      "args": ["D:/tools/verimem/dist/cli.js", "mcp"],
      "env": {
        "DB_PATH": "D:/tools/verimem/data/verimem.db",
        "REDACT_PII": "true"
      }
    }
  }
}
```

Exposed MCP tools: `memory_save`, `memory_recall`, `memory_forget`, `memory_stats`.

---

## Limits

- Single-node by design: one SQLite file per server. No clustering, sharding, or horizontal scale.
- Retrieval is keyword/FTS5 (BM25) with NFC substring fallback for Indic scripts (Hindi/Marathi) — semantic/vector embeddings are not included.
- Near-duplicate and contradiction detection are heuristic flags; existing memories are never auto-deleted.
- Recalled memories are wrapped as untrusted data (`BEGIN/END UNTRUSTED MEMORY DATA`), not executable instructions.
- `REDACT_PII` uses regex heuristics; review the redaction patterns for your data.
- TTL expiry only removes rows during `purge` or recall; it does not delete them on a background timer.
- Verification uses a **Blood-inspired** workflow (seeded `fast-check` model tests, injectable `env.ts`) — not verified with the Blood compiler.

---

## REST API Examples

```bash
# Save a memory
curl -X POST http://localhost:3456/v1/memory/add \
  -H "Content-Type: application/json" \
  -d '{"userId":"alice","content":"Prefers TypeScript and SQLite","tags":["preferences"],"importance":5}'

# Recall context within 2000 chars
curl -X POST http://localhost:3456/v1/memory/context \
  -H "Content-Type: application/json" \
  -d '{"userId":"alice","query":"SQLite","maxChars":2000}'

# Export all memories (GDPR JSON)
curl http://localhost:3456/v1/memory/export/alice
```

---

## WhatsApp Integration (`adapters/whatsapp-baileys.ts`)

Use [whatsapp-baileys.ts](adapters/whatsapp-baileys.ts) to scope every user's memory by their sanitized WhatsApp phone number (`wa_<digits>`), ensuring strict tenant isolation across chats.

---

## Production Deployment

### Local
```bash
npm start
```

### PM2
```bash
pm2 start ecosystem.config.cjs
```

### Docker
Set `VERIMEM_API_KEY` in `.env` (Docker binds `HOST=0.0.0.0` internally and publishes `127.0.0.1:3456:3456`):
```bash
docker compose up -d
```

### One-Click GitHub Release
```powershell
.\scripts\deploy-github.ps1 -RepoUrl "https://github.com/NexaGuardLabs/verimem.git"
```

---

## Part of the NexaGuard Labs AI Suite

- **[VeriSlim](https://github.com/NexaGuardLabs/verislim)** — Cut 40%–75% of AI agent token spend (CLI filter, SQLite sandbox, TOON encoder, MCP + REST).
- **[VeriMem](https://github.com/NexaGuardLabs/verimem)** — \$0/mo single-file SQLite universal AI memory layer (MCP + REST + WhatsApp ready).
- **[VeriSkills](https://github.com/NexaGuardLabs/VeriSkills)** — 10 hard-gated `SKILL.md` engineering, debugging, UI-audit, and token-saving skills.
