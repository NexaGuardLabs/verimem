#!/usr/bin/env node
import 'dotenv/config';
import { createApp } from './api/server.js';
import { MemoryEngine } from './core/engine.js';
import { SystemClock } from './core/env.js';
import { RegexPiiRedactor } from './core/pii-redactor.js';
import { SqliteMemoryStore } from './core/sqlite-store.js';
import { startMcpStdioServer } from './mcp/mcp-server.js';

function createRuntime(): { engine: MemoryEngine; store: SqliteMemoryStore } {
  const dbPath = process.env['DB_PATH'] ?? './data/verimem.db';
  const redactPii = process.env['REDACT_PII'] === 'true';
  const store = new SqliteMemoryStore(dbPath);
  const engine = new MemoryEngine({
    clock: new SystemClock(),
    store,
    redactor: new RegexPiiRedactor(),
    redactPii,
  });
  return { engine, store };
}

async function main(): Promise<void> {
  const command = process.argv[2] ?? 'serve';
  const { engine, store } = createRuntime();

  if (command === 'serve') {
    const port = Number(process.env['PORT'] ?? '3456');
    const apiKey = process.env['VERIMEM_API_KEY'];
    const corsOrigin = process.env['CORS_ORIGIN'];
    const rateLimitWindowMs = process.env['RATE_LIMIT_WINDOW_MS']
      ? Number(process.env['RATE_LIMIT_WINDOW_MS'])
      : undefined;
    const rateLimitMax = process.env['RATE_LIMIT_MAX']
      ? Number(process.env['RATE_LIMIT_MAX'])
      : undefined;

    const app = createApp(engine, {
      apiKey,
      corsOrigin,
      rateLimitWindowMs,
      rateLimitMax,
    });

    const server = app.listen(port, () => {
      console.log(`VeriMem REST API listening on http://localhost:${port}`);
    });

    const shutdown = () => {
      server.close(() => {
        store.close();
        process.exit(0);
      });
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
    return;
  }

  if (command === 'mcp') {
    await startMcpStdioServer(engine);
    return;
  }

  if (command === 'purge') {
    const result = engine.purgeExpired();
    store.close();
    if (result.ok) {
      console.log(`Purged ${result.value.purged} expired/deleted memory rows.`);
      process.exit(0);
    }
    console.error('Purge failed:', result.error);
    process.exit(1);
  }

  console.error(`Unknown command: "${command}". Use "serve", "mcp", or "purge".`);
  store.close();
  process.exit(1);
}

main().catch((error: unknown) => {
  console.error('Fatal VeriMem error:', error);
  process.exit(1);
});
