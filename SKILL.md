---
name: verimem
description: Use VeriMem as a free, self-hosted, contract-verified persistent memory layer via REST API or stdio MCP tools.
---

# VeriMem Agent Skill

VeriMem provides persistent, tenant-isolated, FTS5-searchable memory for AI agents without external databases or cloud costs.

## Setup & Start

```bash
npm install
npm run verify
npm run build
npm start
```

## MCP Tools (Stdio)

Run `node dist/cli.js mcp` (or `npm run mcp`) to expose:
- `memory_save`: Save a fact (`userId`, `content`, optional `agentId`, `tags`, `importance` 1–5, `ttlSeconds`).
- `memory_recall`: Search or list recent memories within `maxChars` budget (`userId`, optional `query`, `limit`, `maxChars`, `tags`).
- `memory_forget`: Soft-delete a memory (`id`, `userId`).
- `memory_stats`: Return active/expired/deleted counts and average importance (`userId`).

## REST Endpoints

Base URL: `http://localhost:3456` (add `Authorization: Bearer <VERIMEM_API_KEY>` if configured).
- `GET /health`
- `POST /v1/memory/add`
- `POST /v1/memory/context`
- `PATCH /v1/memory/:id`
- `DELETE /v1/memory/:id?userId=...`
- `GET /v1/memory/export/:userId`
- `GET /v1/memory/stats/:userId`

## Verification Gate

Always run before finishing any change:
```bash
npm run verify
```
