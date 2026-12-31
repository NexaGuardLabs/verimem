# AGENTS.md — VeriMem Architecture & Verification Guide

## Architecture Boundaries
- `src/contracts/memory.schema.ts`: Single source of truth for Zod schemas, domain types, and `Result<T, E>` discriminated unions. Core functions must return `Result` and never throw unhandled exceptions.
- `src/core/env.ts`: Dependency-injection interfaces (`Clock`, `MemoryStore`, `PiiRedactor`, `EngineEnv`). Keep core logic decoupled from Node globals and disk I/O.
- `src/core/engine.ts`: Pure business logic (validation, optional PII redaction, SHA-256 deduplication, hybrid recall packing within `maxChars`, GDPR export).
- `src/core/sqlite-store.ts`: `better-sqlite3` WAL + FTS5 implementation. Never interpolate untrusted strings into SQL or FTS5 `MATCH` without sanitization (`buildSafeFtsQuery`).
- `src/api/server.ts`: Express REST transport. Maps `Result` errors to HTTP status codes (`400`, `401`, `404`, `500`).
- `src/mcp/mcp-server.ts`: `@modelcontextprotocol/sdk` stdio MCP server exposing `memory_save`, `memory_recall`, `memory_forget`, `memory_stats`.

## Contract Rules
- Strict TypeScript (`strict`, `noUncheckedIndexedAccess`, `noImplicitReturns`, `exactOptionalPropertyTypes`).
- Every memory operation must be scoped by `userId` (strict tenant isolation).
- `recallContext` must never exceed `maxChars`.

## Verification Commands
- Full verification: `npm run verify` (`tsc --noEmit && vitest run`)
- Incremental tests: `npm run verify:changed`
- Production build: `npm run build`
