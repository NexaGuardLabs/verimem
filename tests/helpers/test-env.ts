import type {
  MemoryRecord,
  MemoryStats,
  ScoredMemory,
} from '../../src/contracts/memory.schema.js';
import { MemoryEngine } from '../../src/core/engine.js';
import type {
  Clock,
  InsertMemoryParams,
  ListRecentParams,
  MemoryStore,
  SearchFtsParams,
  UpdateMemoryParams,
} from '../../src/core/env.js';
import { RegexPiiRedactor } from '../../src/core/pii-redactor.js';

export class FixedClock implements Clock {
  constructor(private currentNow = 1_700_000_000_000) {}

  now(): number {
    return this.currentNow;
  }

  advanceMs(ms: number): void {
    this.currentNow += ms;
  }

  advanceSeconds(seconds: number): void {
    this.currentNow += seconds * 1000;
  }
}

export class MemStore implements MemoryStore {
  private readonly rows = new Map<string, MemoryRecord>();

  private isActive(rec: MemoryRecord, now: number): boolean {
    if (rec.deletedAt !== null) return false;
    if (rec.expiresAt !== null && rec.expiresAt <= now) return false;
    return true;
  }

  private matchesTags(recTags: readonly string[], filterTags?: readonly string[]): boolean {
    if (!filterTags || filterTags.length === 0) return true;
    const set = new Set(recTags);
    return filterTags.every((t) => set.has(t));
  }

  insert(params: InsertMemoryParams): MemoryRecord {
    const rec: MemoryRecord = {
      id: params.id,
      userId: params.userId,
      agentId: params.agentId,
      content: params.content,
      contentHash: params.contentHash,
      tags: [...params.tags],
      importance: params.importance,
      source: params.source ?? 'manual',
      expiresAt: params.expiresAt,
      createdAt: params.now,
      updatedAt: params.now,
      deletedAt: null,
    };
    this.rows.set(rec.id, rec);
    return rec;
  }

  findDuplicate(
    userId: string,
    agentId: string,
    contentHash: string,
    now: number,
  ): MemoryRecord | null {
    for (const rec of this.rows.values()) {
      if (
        rec.userId === userId &&
        rec.agentId === agentId &&
        rec.contentHash === contentHash &&
        this.isActive(rec, now)
      ) {
        return rec;
      }
    }
    return null;
  }

  searchFts(params: SearchFtsParams): ScoredMemory[] {
    const terms = params.query
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 0);

    const results: ScoredMemory[] = [];
    for (const rec of this.rows.values()) {
      if (!this.isActive(rec, params.now)) continue;
      if (rec.userId !== params.userId) continue;
      if (params.agentId && rec.agentId !== params.agentId) continue;
      if (!this.matchesTags(rec.tags, params.tags)) continue;

      const haystack = `${rec.content} ${rec.tags.join(' ')}`.toLowerCase();
      const hits = terms.filter((t) => haystack.includes(t)).length;
      if (terms.length > 0 && hits === 0) continue;

      const score = Number(
        ((hits / Math.max(1, terms.length)) * 0.6 + (rec.importance / 5) * 0.4).toFixed(6),
      );
      results.push({ ...rec, score });
    }

    results.sort((a, b) => b.score - a.score || b.updatedAt - a.updatedAt);
    return results.slice(0, params.limit);
  }

  listRecent(params: ListRecentParams): ScoredMemory[] {
    const results: ScoredMemory[] = [];
    for (const rec of this.rows.values()) {
      if (!this.isActive(rec, params.now)) continue;
      if (rec.userId !== params.userId) continue;
      if (params.agentId && rec.agentId !== params.agentId) continue;
      if (!this.matchesTags(rec.tags, params.tags)) continue;
      results.push({ ...rec, score: rec.importance / 5 });
    }
    results.sort((a, b) => b.importance - a.importance || b.updatedAt - a.updatedAt);
    return results.slice(0, params.limit);
  }

  update(params: UpdateMemoryParams): MemoryRecord | null {
    const existing = this.rows.get(params.id);
    if (!existing || existing.userId !== params.userId || existing.deletedAt !== null) {
      return null;
    }

    const updated: MemoryRecord = {
      ...existing,
      content: params.content ?? existing.content,
      contentHash: params.contentHash ?? existing.contentHash,
      tags: params.tags !== undefined ? [...params.tags] : existing.tags,
      importance: params.importance ?? existing.importance,
      expiresAt: params.expiresAt !== undefined ? params.expiresAt : existing.expiresAt,
      updatedAt: params.now,
    };
    this.rows.set(params.id, updated);
    return updated;
  }

  softDelete(id: string, userId: string, now: number): boolean {
    const existing = this.rows.get(id);
    if (!existing || existing.userId !== userId || existing.deletedAt !== null) {
      return false;
    }
    this.rows.set(id, { ...existing, deletedAt: now, updatedAt: now });
    return true;
  }

  purgeExpired(now: number): number {
    let count = 0;
    for (const [id, rec] of this.rows.entries()) {
      if (rec.deletedAt !== null || (rec.expiresAt !== null && rec.expiresAt <= now)) {
        this.rows.delete(id);
        count++;
      }
    }
    return count;
  }

  exportAll(userId: string, now: number): MemoryRecord[] {
    return Array.from(this.rows.values())
      .filter((r) => r.userId === userId && this.isActive(r, now))
      .sort((a, b) => a.createdAt - b.createdAt);
  }

  stats(userId: string, now: number): MemoryStats {
    let totalActive = 0;
    let totalExpired = 0;
    let totalDeleted = 0;
    let importanceSum = 0;
    const agents = new Set<string>();

    for (const rec of this.rows.values()) {
      if (rec.userId !== userId) continue;
      if (rec.deletedAt !== null) {
        totalDeleted++;
      } else if (rec.expiresAt !== null && rec.expiresAt <= now) {
        totalExpired++;
      } else {
        totalActive++;
        importanceSum += rec.importance;
        agents.add(rec.agentId);
      }
    }

    return {
      userId,
      totalActive,
      totalExpired,
      totalDeleted,
      avgImportance: totalActive > 0 ? Number((importanceSum / totalActive).toFixed(2)) : 0,
      agents: Array.from(agents),
    };
  }

  countAll(): number {
    return this.rows.size;
  }
}

export function createTestEngine(redactPii = false): {
  engine: MemoryEngine;
  clock: FixedClock;
  store: MemStore;
} {
  const clock = new FixedClock();
  const store = new MemStore();
  const engine = new MemoryEngine({
    clock,
    store,
    redactor: new RegexPiiRedactor(),
    redactPii,
  });
  return { engine, clock, store };
}
