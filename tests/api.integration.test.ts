import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, resolveServeConfig } from '../src/api/server.js';
import { MemoryEngine } from '../src/core/engine.js';
import { SystemClock } from '../src/core/env.js';
import { RegexPiiRedactor } from '../src/core/pii-redactor.js';
import { SqliteMemoryStore } from '../src/core/sqlite-store.js';

describe('REST API Integration Tests (SQLite FTS5 + Supertest)', () => {
  const stores: SqliteMemoryStore[] = [];

  function setupTestServer(apiKey?: string) {
    const store = new SqliteMemoryStore(':memory:');
    stores.push(store);
    const engine = new MemoryEngine({
      clock: new SystemClock(),
      store,
      redactor: new RegexPiiRedactor(),
      redactPii: false,
    });
    return createApp(engine, { apiKey });
  }

  afterEach(() => {
    while (stores.length > 0) {
      stores.pop()?.close();
    }
  });

  it('GET /health returns 200 without auth', async () => {
    const app = setupTestServer('secret-token');
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('healthy');
  });

  it('rejects /v1/* requests with 401 when apiKey is configured and Bearer token is missing', async () => {
    const app = setupTestServer('secret-token');
    const res = await request(app)
      .post('/v1/memory/add')
      .send({ userId: 'u1', content: 'test memory' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('supports full lifecycle: add -> context -> patch -> export -> stats -> delete', async () => {
    const app = setupTestServer('secret-token');
    const auth = { Authorization: 'Bearer secret-token' };

    // 1. Add
    const addRes = await request(app)
      .post('/v1/memory/add')
      .set(auth)
      .send({
        userId: 'alice',
        content: 'Alice prefers dark mode and SQLite storage',
        tags: ['preferences', 'db'],
        importance: 5,
      });
    expect(addRes.status).toBe(201);
    const id = addRes.body.data.id as string;

    // 2. Context recall (FTS5)
    const ctxRes = await request(app)
      .post('/v1/memory/context')
      .set(auth)
      .send({ userId: 'alice', query: 'SQLite', maxChars: 2000 });
    expect(ctxRes.status).toBe(200);
    expect(ctxRes.body.data.memories.length).toBe(1);
    expect(ctxRes.body.data.contextBlock).toContain('SQLite storage');

    // 3. Patch
    const patchRes = await request(app)
      .patch(`/v1/memory/${id}`)
      .set(auth)
      .send({ userId: 'alice', importance: 4 });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.importance).toBe(4);

    // 4. Export
    const exportRes = await request(app).get('/v1/memory/export/alice').set(auth);
    expect(exportRes.status).toBe(200);
    expect(exportRes.body.data.count).toBe(1);

    // 5. Stats
    const statsRes = await request(app).get('/v1/memory/stats/alice').set(auth);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.totalActive).toBe(1);

    // 6. Delete
    const delRes = await request(app).delete(`/v1/memory/${id}?userId=alice`).set(auth);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.deleted).toBe(true);
  });

  it('returns 400 VALIDATION_ERROR on invalid payload', async () => {
    const app = setupTestServer();
    const res = await request(app)
      .post('/v1/memory/add')
      .send({ userId: '', content: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('disables CORS headers when corsOrigin is not configured, and enables when set', async () => {
    const appNoCors = setupTestServer();
    const resNoCors = await request(appNoCors)
      .get('/health')
      .set('Origin', 'https://evil.example.com');
    expect(resNoCors.headers['access-control-allow-origin']).toBeUndefined();

    const store = new SqliteMemoryStore(':memory:');
    stores.push(store);
    const engine = new MemoryEngine({
      clock: new SystemClock(),
      store,
      redactor: new RegexPiiRedactor(),
      redactPii: false,
    });
    const appWithCors = createApp(engine, { corsOrigin: 'https://app.example.com' });
    const resWithCors = await request(appWithCors)
      .get('/health')
      .set('Origin', 'https://app.example.com');
    expect(resWithCors.headers['access-control-allow-origin']).toBe('https://app.example.com');
  });

  it('resolveServeConfig defaults to 127.0.0.1 and refuses non-loopback host without VERIMEM_API_KEY', () => {
    const defaultCfg = resolveServeConfig({});
    expect(defaultCfg.ok).toBe(true);
    if (defaultCfg.ok) {
      expect(defaultCfg.value.host).toBe('127.0.0.1');
      expect(defaultCfg.value.port).toBe(3456);
    }

    const unsafeCfg = resolveServeConfig({ HOST: '0.0.0.0' });
    expect(unsafeCfg.ok).toBe(false);
    if (!unsafeCfg.ok) {
      expect(unsafeCfg.error.code).toBe('UNAUTHORIZED');
    }

    const safeRemoteCfg = resolveServeConfig({
      HOST: '0.0.0.0',
      VERIMEM_API_KEY: 'my-secret-key',
    });
    expect(safeRemoteCfg.ok).toBe(true);
    if (safeRemoteCfg.ok) {
      expect(safeRemoteCfg.value.host).toBe('0.0.0.0');
      expect(safeRemoteCfg.value.apiKey).toBe('my-secret-key');
    }
  });
});
