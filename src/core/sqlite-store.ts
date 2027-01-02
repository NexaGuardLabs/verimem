import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type {
  MemoryRecord,
  MemoryStats,
  ScoredMemory,
} from '../contracts/memory.schema.js';
import type {
  InsertMemoryParams,
  ListRecentParams,
  MemoryStore,
  SearchFtsParams,
  UpdateMemoryParams,
} from './env.js';

interface RawMemoryRow {
  id: string;
  user_id: string;
  agent_id: string;
  content: string;
  content_hash: string;
  tags_json: string;
  importance: number;
  source?: string | null;
  expires_at: number | null;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

interface RawScoredRow extends RawMemoryRow {
  bm25_rank: number;
}

function rowToRecord(row: RawMemoryRow): MemoryRecord {
  let parsedTags: string[] = [];
  try {
    const raw: unknown = JSON.parse(row.tags_json);
    if (Array.isArray(raw)) {
      parsedTags = raw.filter((item): item is string => typeof item === 'string');
    }
  } catch {
    parsedTags = [];
  }

  return {
    id: row.id,
    userId: row.user_id,
    agentId: row.agent_id,
    content: row.content,
    contentHash: row.content_hash,
    tags: parsedTags,
    importance: row.importance,
    source: row.source ?? 'manual',
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

/**
 * Sanitizes free-text into safe FTS5 OR-joined quoted terms while preserving
 * Unicode combining marks (\p{M}) used by Hindi/Marathi (Devanagari).
 */
export function buildSafeFtsQuery(rawQuery: string): string | null {
  const tokens = rawQuery
    .normalize('NFC')
    .trim()
    .split(/[^\p{L}\p{M}\p{N}_]+/u)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);

  if (tokens.length === 0) {
    return null;
  }

  return tokens.map((t) => `"${t.replace(/"/g, '""')}"`).join(' OR ');
}

function computeHybridScore(
  bm25Rank: number,
  importance: number,
  updatedAt: number,
  now: number,
): number {
  // SQLite FTS5 bm25() returns negative numbers (closer to -inf = better match)
  const textRelevance = bm25Rank < 0 ? Math.min(1, -bm25Rank / 10) : 0;
  const importanceScore = importance / 5;
  const ageDays = Math.max(0, (now - updatedAt) / (1000 * 60 * 60 * 24));
  const recencyScore = 1 / (1 + ageDays / 30);

  return Number((textRelevance * 0.55 + importanceScore * 0.3 + recencyScore * 0.15).toFixed(6));
}

function matchesAllTags(recordTags: readonly string[], filterTags?: readonly string[]): boolean {
  if (!filterTags || filterTags.length === 0) {
    return true;
  }
  const tagSet = new Set(recordTags);
  return filterTags.every((t) => tagSet.has(t));
}

export class SqliteMemoryStore implements MemoryStore {
  private readonly db: Database.Database;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      mkdirSync(dirname(dbPath), { recursive: true });
    }
    this.db = new Database(dbPath);
    this.initSchema();
  }

  private initSchema(): void {
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('synchronous = NORMAL');
    this.db.pragma('foreign_keys = ON');

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS memories (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        agent_id TEXT NOT NULL DEFAULT 'default',
        content TEXT NOT NULL,
        content_hash TEXT NOT NULL,
        tags_json TEXT NOT NULL DEFAULT '[]',
        importance INTEGER NOT NULL DEFAULT 3,
        source TEXT NOT NULL DEFAULT 'manual',
        expires_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER
      );

      CREATE INDEX IF NOT EXISTS idx_memories_user_active
        ON memories (user_id, deleted_at, expires_at);

      CREATE INDEX IF NOT EXISTS idx_memories_dedup
        ON memories (user_id, agent_id, content_hash);

      CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(
        content,
        tags_json,
        content='memories',
        content_rowid='rowid'
      );

      CREATE TRIGGER IF NOT EXISTS memories_ai AFTER INSERT ON memories BEGIN
        INSERT INTO memories_fts(rowid, content, tags_json)
        VALUES (new.rowid, new.content, new.tags_json);
      END;

      CREATE TRIGGER IF NOT EXISTS memories_ad AFTER DELETE ON memories BEGIN
        INSERT INTO memories_fts(memories_fts, rowid, content, tags_json)
        VALUES ('delete', old.rowid, old.content, old.tags_json);
      END;

      CREATE TRIGGER IF NOT EXISTS memories_au AFTER UPDATE ON memories BEGIN
        INSERT INTO memories_fts(memories_fts, rowid, content, tags_json)
        VALUES ('delete', old.rowid, old.content, old.tags_json);
        INSERT INTO memories_fts(rowid, content, tags_json)
        VALUES (new.rowid, new.content, new.tags_json);
      END;
    `);

    const cols = this.db.prepare('PRAGMA table_info(memories)').all() as { name: string }[];
    if (!cols.some((c) => c.name === 'source')) {
      this.db.exec("ALTER TABLE memories ADD COLUMN source TEXT NOT NULL DEFAULT 'manual'");
    }
  }

  insert(params: InsertMemoryParams): MemoryRecord {
    const tagsJson = JSON.stringify(params.tags);
    const source = params.source ?? 'manual';
    const stmt = this.db.prepare(`
      INSERT INTO memories (
        id, user_id, agent_id, content, content_hash, tags_json,
        importance, source, expires_at, created_at, updated_at, deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
    `);

    stmt.run(
      params.id,
      params.userId,
      params.agentId,
      params.content,
      params.contentHash,
      tagsJson,
      params.importance,
      source,
      params.expiresAt,
      params.now,
      params.now,
    );

    return {
      id: params.id,
      userId: params.userId,
      agentId: params.agentId,
      content: params.content,
      contentHash: params.contentHash,
      tags: [...params.tags],
      importance: params.importance,
      source,
      expiresAt: params.expiresAt,
      createdAt: params.now,
      updatedAt: params.now,
      deletedAt: null,
    };
  }

  findDuplicate(
    userId: string,
    agentId: string,
    contentHash: string,
    now: number,
  ): MemoryRecord | null {
    const stmt = this.db.prepare(`
      SELECT * FROM memories
      WHERE user_id = ?
        AND agent_id = ?
        AND content_hash = ?
        AND deleted_at IS NULL
        AND (expires_at IS NULL OR expires_at > ?)
      LIMIT 1
    `);

    const row = stmt.get(userId, agentId, contentHash, now) as RawMemoryRow | undefined;
    return row ? rowToRecord(row) : null;
  }

  searchFts(params: SearchFtsParams): ScoredMemory[] {
    const ftsQuery = buildSafeFtsQuery(params.query);
    if (!ftsQuery) {
      return this.listRecent({
        userId: params.userId,
        agentId: params.agentId,
        limit: params.limit,
        now: params.now,
        tags: params.tags,
      });
    }

    const fetchLimit = params.tags && params.tags.length > 0 ? params.limit * 4 : params.limit;
    const agentClause = params.agentId ? 'AND m.agent_id = ?' : '';
    const sql = `
      SELECT m.*, bm25(memories_fts) AS bm25_rank
      FROM memories_fts
      JOIN memories m ON m.rowid = memories_fts.rowid
      WHERE memories_fts MATCH ?
        AND m.user_id = ?
        ${agentClause}
        AND m.deleted_at IS NULL
        AND (m.expires_at IS NULL OR m.expires_at > ?)
      ORDER BY bm25_rank ASC, m.importance DESC, m.updated_at DESC
      LIMIT ?
    `;

    const args: unknown[] = [ftsQuery, params.userId];
    if (params.agentId) {
      args.push(params.agentId);
    }
    args.push(params.now, fetchLimit);

    const rows = this.db.prepare(sql).all(...args) as RawScoredRow[];
    const scored: ScoredMemory[] = [];

    for (const row of rows) {
      const record = rowToRecord(row);
      if (!matchesAllTags(record.tags, params.tags)) {
        continue;
      }
      scored.push({
        ...record,
        score: computeHybridScore(row.bm25_rank, record.importance, record.updatedAt, params.now),
      });
      if (scored.length >= params.limit) {
        break;
      }
    }

    scored.sort((a, b) => b.score - a.score);
    if (scored.length > 0) {
      return scored;
    }

    // Fallback NFC substring/token match for Indic scripts (Hindi/Marathi) and mixed-language queries
    // where FTS5 unicode61 tokenization may miss combining marks or partial stems.
    const queryTokens = params.query
      .normalize('NFC')
      .toLowerCase()
      .split(/[^\p{L}\p{M}\p{N}_]+/u)
      .map((t) => t.trim())
      .filter((t) => t.length > 0);
    if (queryTokens.length === 0) {
      return scored;
    }

    const activeSql = `
      SELECT * FROM memories
      WHERE user_id = ?
        ${agentClause.replace(/m\./g, '')}
        AND deleted_at IS NULL
        AND (expires_at IS NULL OR expires_at > ?)
      ORDER BY importance DESC, updated_at DESC
    `;
    const activeArgs: unknown[] = [params.userId];
    if (params.agentId) {
      activeArgs.push(params.agentId);
    }
    activeArgs.push(params.now);

    const candidates = this.db.prepare(activeSql).all(...activeArgs) as RawMemoryRow[];
    for (const row of candidates) {
      const record = rowToRecord(row);
      if (!matchesAllTags(record.tags, params.tags)) {
        continue;
      }
      const haystack = `${record.content} ${record.tags.join(' ')}`.normalize('NFC').toLowerCase();
      const hits = queryTokens.filter((tok) => haystack.includes(tok)).length;
      if (hits === 0) {
        continue;
      }
      const rank = -(hits / queryTokens.length) * 5;
      scored.push({
        ...record,
        score: computeHybridScore(rank, record.importance, record.updatedAt, params.now),
      });
      if (scored.length >= params.limit) {
        break;
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored;
  }

  listRecent(params: ListRecentParams): ScoredMemory[] {
    const fetchLimit = params.tags && params.tags.length > 0 ? params.limit * 4 : params.limit;
    const agentClause = params.agentId ? 'AND agent_id = ?' : '';
    const sql = `
      SELECT * FROM memories
      WHERE user_id = ?
        ${agentClause}
        AND deleted_at IS NULL
        AND (expires_at IS NULL OR expires_at > ?)
      ORDER BY importance DESC, updated_at DESC
      LIMIT ?
    `;

    const args: unknown[] = [params.userId];
    if (params.agentId) {
      args.push(params.agentId);
    }
    args.push(params.now, fetchLimit);

    const rows = this.db.prepare(sql).all(...args) as RawMemoryRow[];
    const scored: ScoredMemory[] = [];

    for (const row of rows) {
      const record = rowToRecord(row);
      if (!matchesAllTags(record.tags, params.tags)) {
        continue;
      }
      scored.push({
        ...record,
        score: computeHybridScore(0, record.importance, record.updatedAt, params.now),
      });
      if (scored.length >= params.limit) {
        break;
      }
    }

    return scored;
  }

  update(params: UpdateMemoryParams): MemoryRecord | null {
    const existing = this.db
      .prepare(
        `SELECT * FROM memories WHERE id = ? AND user_id = ? AND deleted_at IS NULL LIMIT 1`,
      )
      .get(params.id, params.userId) as RawMemoryRow | undefined;

    if (!existing) {
      return null;
    }

    const nextContent = params.content ?? existing.content;
    const nextHash = params.contentHash ?? existing.content_hash;
    const nextTagsJson =
      params.tags !== undefined ? JSON.stringify(params.tags) : existing.tags_json;
    const nextImportance = params.importance ?? existing.importance;
    const nextExpiresAt =
      params.expiresAt !== undefined ? params.expiresAt : existing.expires_at;

    this.db
      .prepare(
        `UPDATE memories
         SET content = ?, content_hash = ?, tags_json = ?, importance = ?, expires_at = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`,
      )
      .run(
        nextContent,
        nextHash,
        nextTagsJson,
        nextImportance,
        nextExpiresAt,
        params.now,
        params.id,
        params.userId,
      );

    const updated = this.db
      .prepare(`SELECT * FROM memories WHERE id = ? AND user_id = ? LIMIT 1`)
      .get(params.id, params.userId) as RawMemoryRow | undefined;

    return updated ? rowToRecord(updated) : null;
  }

  softDelete(id: string, userId: string, now: number): boolean {
    const info = this.db
      .prepare(
        `UPDATE memories SET deleted_at = ?, updated_at = ?
         WHERE id = ? AND user_id = ? AND deleted_at IS NULL`,
      )
      .run(now, now, id, userId);

    return info.changes > 0;
  }

  purgeExpired(now: number): number {
    const info = this.db
      .prepare(
        `DELETE FROM memories
         WHERE (expires_at IS NOT NULL AND expires_at <= ?)
            OR deleted_at IS NOT NULL`,
      )
      .run(now);

    return info.changes;
  }

  exportAll(userId: string, now: number): MemoryRecord[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM memories
         WHERE user_id = ?
           AND deleted_at IS NULL
           AND (expires_at IS NULL OR expires_at > ?)
         ORDER BY created_at ASC`,
      )
      .all(userId, now) as RawMemoryRow[];

    return rows.map(rowToRecord);
  }

  stats(userId: string, now: number): MemoryStats {
    const row = this.db
      .prepare(
        `SELECT
           SUM(CASE WHEN deleted_at IS NULL AND (expires_at IS NULL OR expires_at > ?) THEN 1 ELSE 0 END) AS active_count,
           SUM(CASE WHEN deleted_at IS NULL AND expires_at IS NOT NULL AND expires_at <= ? THEN 1 ELSE 0 END) AS expired_count,
           SUM(CASE WHEN deleted_at IS NOT NULL THEN 1 ELSE 0 END) AS deleted_count,
           AVG(CASE WHEN deleted_at IS NULL AND (expires_at IS NULL OR expires_at > ?) THEN importance ELSE NULL END) AS avg_importance
         FROM memories
         WHERE user_id = ?`,
      )
      .get(now, now, now, userId) as
      | {
          active_count: number | null;
          expired_count: number | null;
          deleted_count: number | null;
          avg_importance: number | null;
        }
      | undefined;

    const agentRows = this.db
      .prepare(
        `SELECT DISTINCT agent_id FROM memories
         WHERE user_id = ? AND deleted_at IS NULL AND (expires_at IS NULL OR expires_at > ?)`,
      )
      .all(userId, now) as Array<{ agent_id: string }>;

    return {
      userId,
      totalActive: row?.active_count ?? 0,
      totalExpired: row?.expired_count ?? 0,
      totalDeleted: row?.deleted_count ?? 0,
      avgImportance: row?.avg_importance ? Number(row.avg_importance.toFixed(2)) : 0,
      agents: agentRows.map((a) => a.agent_id),
    };
  }

  close(): void {
    this.db.close();
  }
}
