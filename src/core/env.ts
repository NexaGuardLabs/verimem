import type {
  MemoryRecord,
  MemoryStats,
  ScoredMemory,
} from '../contracts/memory.schema.js';

export interface Clock {
  now(): number;
}

export class SystemClock implements Clock {
  now(): number {
    return Date.now();
  }
}

export interface PiiRedactor {
  redact(text: string): string;
}

export interface InsertMemoryParams {
  readonly id: string;
  readonly userId: string;
  readonly agentId: string;
  readonly content: string;
  readonly contentHash: string;
  readonly tags: readonly string[];
  readonly importance: number;
  readonly source?: string;
  readonly expiresAt: number | null;
  readonly now: number;
}

export interface SearchFtsParams {
  readonly userId: string;
  readonly agentId?: string | undefined;
  readonly query: string;
  readonly limit: number;
  readonly now: number;
  readonly tags?: readonly string[] | undefined;
}

export interface ListRecentParams {
  readonly userId: string;
  readonly agentId?: string | undefined;
  readonly limit: number;
  readonly now: number;
  readonly tags?: readonly string[] | undefined;
}

export interface UpdateMemoryParams {
  readonly id: string;
  readonly userId: string;
  readonly content?: string | undefined;
  readonly contentHash?: string | undefined;
  readonly tags?: readonly string[] | undefined;
  readonly importance?: number | undefined;
  readonly expiresAt?: number | null | undefined;
  readonly now: number;
}

export interface MemoryStore {
  insert(params: InsertMemoryParams): MemoryRecord;
  findDuplicate(
    userId: string,
    agentId: string,
    contentHash: string,
    now: number,
  ): MemoryRecord | null;
  searchFts(params: SearchFtsParams): ScoredMemory[];
  listRecent(params: ListRecentParams): ScoredMemory[];
  update(params: UpdateMemoryParams): MemoryRecord | null;
  softDelete(id: string, userId: string, now: number): boolean;
  purgeExpired(now: number): number;
  exportAll(userId: string, now: number): MemoryRecord[];
  stats(userId: string, now: number): MemoryStats;
}

export interface EngineEnv {
  readonly clock: Clock;
  readonly store: MemoryStore;
  readonly redactor: PiiRedactor;
  readonly redactPii: boolean;
  readonly rejectJunk?: boolean;
  readonly rejectUnredactedSecrets?: boolean;
}
