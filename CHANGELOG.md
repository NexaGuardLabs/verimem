# Changelog

All notable changes to **VeriMem** will be documented in this file.

## [1.0.0] — Initial Public Release

VeriMem is a 100% free, MIT-licensed, self-hosted universal AI memory layer built on single-file SQLite + FTS5 with strict contract verification and native MCP + REST interfaces.

### Highlights
- **Zero-Cost Single-File Storage:** Runs on `better-sqlite3` (WAL mode) + FTS5 full-text search with BM25, importance (1–5), and recency hybrid ranking. No Docker, Postgres, or external vector DB required.
- **Universal Compatibility:** Exposes both a REST API (`/v1/memory/*`) and a stdio MCP server (`memory_save`, `memory_recall`, `memory_forget`, `memory_stats`) for Claude Desktop, Cursor, Windsurf, Antigravity, OpenAI, Gemini, Ollama, and WhatsApp bots.
- **Contract-Verified Core:** Strict Zod refinement schemas, `Result<T, E>` error handling, SHA-256 deduplication, TTL auto-expiry, optional PII/secret redaction (`REDACT_PII=true`), and GDPR JSON export.
- **Property-Based Fuzz Testing:** Verified with `vitest` + `fast-check` enforcing strict `userId` tenant isolation, character budget caps, and deduplication invariants.
- **Agent-Ready Onboarding:** Includes `SKILL.md`, `AGENTS.md`, and drop-in adapters (`adapters/openai.ts`, `gemini.ts`, `claude.ts`, `ollama.ts`, `whatsapp-baileys.ts`).

### Quickstart
```bash
git clone https://github.com/payyogi13/verimem.git
cd verimem
npm install
npm run verify
npm start
```
