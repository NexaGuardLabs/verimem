import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MemoryEngine } from '../src/core/engine.js';
import { RegexPiiRedactor } from '../src/core/pii-redactor.js';
import { buildSafeFtsQuery, SqliteMemoryStore } from '../src/core/sqlite-store.js';
import { FixedClock } from './helpers/test-env.js';

describe('VeriMem Phase 2: Source/Time, Markdown Export, and Hindi/Marathi/Mixed Recall', () => {
  it('records source and timestamps and exports Markdown strictly scoped to one user', () => {
    const store = new SqliteMemoryStore(':memory:');
    const clock = new FixedClock(1_700_000_000_000);
    const engine = new MemoryEngine({
      clock,
      store,
      redactor: new RegexPiiRedactor(),
      redactPii: false,
    });

    const a1 = engine.addMemory({
      userId: 'alice',
      source: 'claude-code',
      content: 'Alice prefers SQLite WAL mode',
      tags: ['db'],
      importance: 5,
    });
    expect(a1.ok).toBe(true);
    if (a1.ok) {
      expect(a1.value.source).toBe('claude-code');
      expect(a1.value.createdAt).toBe(1_700_000_000_000);
    }

    // Store another user's secret memory that must NEVER leak into Alice's export
    engine.addMemory({
      userId: 'bob',
      source: 'whatsapp',
      content: 'BOB_PRIVATE_SECRET_DO_NOT_LEAK',
    });

    const mdRes = engine.exportUserMemoriesMarkdown('alice');
    expect(mdRes.ok).toBe(true);
    if (mdRes.ok) {
      expect(mdRes.value.count).toBe(1);
      expect(mdRes.value.markdown).toContain('claude-code');
      expect(mdRes.value.markdown).toContain('Alice prefers SQLite WAL mode');
      expect(mdRes.value.markdown).not.toContain('BOB_PRIVATE_SECRET_DO_NOT_LEAK');
    }

    store.close();
  });

  it('CLI export writes Markdown and refuses to overwrite without --force', () => {
    const dbFile = join(tmpdir(), `verimem-export-${process.pid}.db`);
    const outFile = join(tmpdir(), `verimem-export-${process.pid}.md`);
    try {
      const store = new SqliteMemoryStore(dbFile);
      const engine = new MemoryEngine({
        clock: new FixedClock(1_700_000_000_000),
        store,
        redactor: new RegexPiiRedactor(),
        redactPii: false,
      });
      engine.addMemory({ userId: 'alice', source: 'cli-test', content: 'Alice uses VeriMem' });
      engine.addMemory({ userId: 'bob', source: 'cli-test', content: 'Bob private note' });
      store.close();

      writeFileSync(outFile, 'existing content', 'utf8');

      // Without --force: must fail and preserve existing file
      const failRes = spawnSync(
        process.execPath,
        ['--import', 'tsx', 'src/cli.ts', 'export', 'alice', '--out', outFile],
        { encoding: 'utf8', env: { ...process.env, DB_PATH: dbFile } },
      );
      expect(failRes.status).toBe(1);
      expect(`${failRes.stdout ?? ''}${failRes.stderr ?? ''}`).toContain('--force');
      expect(readFileSync(outFile, 'utf8')).toBe('existing content');

      // With --force: overwrites with Alice's memories only
      const okRes = spawnSync(
        process.execPath,
        ['--import', 'tsx', 'src/cli.ts', 'export', 'alice', '--out', outFile, '--force'],
        { encoding: 'utf8', env: { ...process.env, DB_PATH: dbFile } },
      );
      expect(okRes.status).toBe(0);
      expect(existsSync(outFile)).toBe(true);
      const md = readFileSync(outFile, 'utf8');
      expect(md).toContain('Alice uses VeriMem');
      expect(md).not.toContain('Bob private note');
    } finally {
      rmSync(dbFile, { force: true });
      rmSync(`${dbFile}-wal`, { force: true });
      rmSync(`${dbFile}-shm`, { force: true });
      rmSync(outFile, { force: true });
    }
  }, 30000);

  it('preserves Devanagari combining marks in FTS query and recalls Hindi, Marathi, and mixed-language memories', () => {
    const fts = buildSafeFtsQuery('मराठी आणि टाइपस्क्रिप्ट');
    expect(fts).toBe('"मराठी" OR "आणि" OR "टाइपस्क्रिप्ट"');

    const store = new SqliteMemoryStore(':memory:');
    const engine = new MemoryEngine({
      clock: new FixedClock(1_700_000_000_000),
      store,
      redactor: new RegexPiiRedactor(),
      redactPii: false,
    });

    // Hindi
    engine.addMemory({
      userId: 'yogesh',
      content: 'मुझे टाइपस्क्रिप्ट और SQLite डेटाबेस पसंद है',
      tags: ['hindi'],
    });
    // Marathi
    engine.addMemory({
      userId: 'yogesh',
      content: 'मला मराठी भाषेत नोट्स आणि डार्क मोड आवडतो',
      tags: ['marathi'],
    });
    // Mixed English + Marathi/Hindi
    engine.addMemory({
      userId: 'yogesh',
      content: 'NexaGuard प्रोजेक्टमध्ये SQLite WAL वापरले आहे',
      tags: ['mixed'],
    });

    const hindiRecall = engine.recallContext({ userId: 'yogesh', query: 'टाइपस्क्रिप्ट', limit: 5 });
    expect(hindiRecall.ok).toBe(true);
    if (hindiRecall.ok) {
      expect(hindiRecall.value.memories.length).toBeGreaterThanOrEqual(1);
      expect(hindiRecall.value.memories[0]?.content).toContain('टाइपस्क्रिप्ट');
    }

    const marathiRecall = engine.recallContext({ userId: 'yogesh', query: 'मराठी डार्क', limit: 5 });
    expect(marathiRecall.ok).toBe(true);
    if (marathiRecall.ok) {
      expect(marathiRecall.value.memories.length).toBeGreaterThanOrEqual(1);
      expect(marathiRecall.value.memories[0]?.content).toContain('मराठी');
    }

    const mixedRecall = engine.recallContext({ userId: 'yogesh', query: 'प्रोजेक्टमध्ये WAL', limit: 5 });
    expect(mixedRecall.ok).toBe(true);
    if (mixedRecall.ok) {
      expect(mixedRecall.value.memories.length).toBeGreaterThanOrEqual(1);
      expect(mixedRecall.value.memories.some((m) => m.content.includes('NexaGuard'))).toBe(true);
    }

    store.close();
  });
});
