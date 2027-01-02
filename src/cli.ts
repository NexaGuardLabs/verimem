#!/usr/bin/env node
import 'dotenv/config';
import { existsSync, writeFileSync } from 'node:fs';
import { createApp, resolveServeConfig } from './api/server.js';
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
    rejectJunk: true,
    rejectUnredactedSecrets: true,
  });
  return { engine, store };
}

async function main(): Promise<void> {
  const command = process.argv[2] ?? 'serve';
  if (command === '--help' || command === '-h') {
    console.log('VeriMem — Contract-Verified Universal AI Memory Layer');
    console.log('Usage: verimem <serve | mcp | purge | export <userId> [--out <file>] [--force]>');
    process.exit(0);
  }
  const { engine, store } = createRuntime();

  if (command === 'serve') {
    const configResult = resolveServeConfig(process.env);
    if (!configResult.ok) {
      console.error(`Configuration error: ${configResult.error.message}`);
      store.close();
      process.exit(1);
    }

    const { host, port, apiKey, corsOrigin, rateLimitWindowMs, rateLimitMax } = configResult.value;
    const app = createApp(engine, {
      apiKey,
      corsOrigin,
      rateLimitWindowMs,
      rateLimitMax,
    });

    const server = app.listen(port, host, () => {
      console.log(`VeriMem REST API listening on http://${host}:${port}`);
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

  if (command === 'export') {
    const userId = process.argv[3] ?? '';
    const args = process.argv.slice(4);
    const outIdx = args.indexOf('--out');
    const outPath = outIdx >= 0 ? args[outIdx + 1] : undefined;
    const force = args.includes('--force');

    const result = engine.exportUserMemoriesMarkdown(userId);
    store.close();
    if (!result.ok) {
      console.error(`Export failed: ${result.error.message}`);
      process.exit(1);
    }

    if (outPath) {
      if (existsSync(outPath) && !force) {
        console.error(`Refusing to overwrite existing file "${outPath}" without --force.`);
        process.exit(1);
      }
      writeFileSync(outPath, result.value.markdown, 'utf8');
      console.log(`Exported ${result.value.count} memories for "${result.value.userId}" to ${outPath}.`);
      process.exit(0);
    }

    console.log(result.value.markdown);
    process.exit(0);
  }

  console.error(`Unknown command: "${command}". Use "serve", "mcp", "purge", or "export".`);
  store.close();
  process.exit(1);
}

main().catch((error: unknown) => {
  console.error('Fatal VeriMem error:', error);
  process.exit(1);
});
