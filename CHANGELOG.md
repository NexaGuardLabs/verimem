# Changelog

All notable changes to **VeriMem** will be documented in this file.

## [Unreleased]

## [1.1.0] — 2027-01-02

- **Conflict & Guardrail Engine:** Flags near-duplicates and potential contradictions without auto-deleting existing memories; rejects low-signal junk and unredacted secrets (`rejectJunk`, `rejectUnredactedSecrets`); adds PEM private key redaction.
- **Prompt-Injection Defense:** Wraps `recallContext` output in `<!-- BEGIN/END UNTRUSTED MEMORY DATA -->` boundaries and escapes embedded delimiters/control characters.
- **Source Tracking & Markdown Export:** Records `source` alongside `createdAt`/`updatedAt` (with SQLite `ALTER TABLE` migration); adds `exportUserMemoriesMarkdown` and `verimem export <userId> [--out <file>] [--force]` (strictly scoped by user).
- **Indic Recall Fix:** Preserves Unicode combining marks (`\p{M}`) in `buildSafeFtsQuery` with NFC fallback matching for Hindi, Marathi, and mixed-language recall.
- **Verification:** Added seeded `fast-check` model tests, `cli --help`, CI `fail-fast: false`, and `verify = tsc --noEmit && vitest run && npm run build && node dist/cli.js --help` (Blood-inspired verification workflow).

## [1.0.2] — 2027-01-01

- **Node.js >= 22.12.0:** Required `engines.node >=22.12.0` (Node 20 is no longer supported).
- **Dependencies:** Upgraded `vitest` to `^5.1.2` (clearing `tinypool` / `@vitest/mocker` advisories) and pinned `better-sqlite3` to `^12.11.1` for prebuilt Node 22/24 binary support.
- **Release Tooling:** Added `"prepublishOnly": "npm run verify && npm run build"` to `package.json`.
- **Documentation:** Replaced remaining `payyogi13` links with `NexaGuardLabs` in `CHANGELOG.md` and `RELEASE_NOTES_v1.0.0.md`.

## [1.0.1] — Security Hardening & Node 22+

- **Node.js >= 22.12.0:** Node `>=22.12.0` is now required and Node 20 is no longer supported (`engines.node`, CI matrix `[22, 24]`, and `Dockerfile` `node:22-alpine` for both stages).
- **Loopback-First Binding:** Server now listens on `127.0.0.1` by default (`HOST` setting) and refuses to start on any non-loopback host without `VERIMEM_API_KEY`.
- **Opt-In CORS:** Disabled CORS by default unless `CORS_ORIGIN` is explicitly configured.
- **Docker Hardening:** Set `HOST=0.0.0.0`, required `VERIMEM_API_KEY`, and published `127.0.0.1:3456:3456` in `docker-compose.yml`.
- **Dependency Upgrade:** Upgraded `zod` to `^4.6.7`.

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
git clone https://github.com/NexaGuardLabs/verimem.git
cd verimem
npm install
npm run verify
npm start
```
