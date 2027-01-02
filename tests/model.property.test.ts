import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MemoryEngine } from '../src/core/engine.js';
import { RegexPiiRedactor } from '../src/core/pii-redactor.js';
import { FixedClock, MemStore } from './helpers/test-env.js';

const REPLAY_SEED = 20270102;
const userArb = fc.stringMatching(/^[a-zA-Z0-9_-]{3,20}$/);
const contentArb = fc
  .string({ minLength: 4, maxLength: 120 })
  .map((s) => s.trim())
  .filter((s) => s.length >= 4);

describe('VeriMem Model-Based Property Tests (Seeded)', () => {
  it('enforces user isolation, TTL expiry via FixedClock, deduplication, and maxChars budget', () => {
    fc.assert(
      fc.property(
        userArb,
        userArb,
        fc.array(contentArb, { minLength: 1, maxLength: 12 }),
        fc.integer({ min: 64, max: 800 }),
        fc.integer({ min: 60, max: 300 }),
        (userA, rawUserB, items, maxChars, ttlSeconds) => {
          const userB = rawUserB === userA ? `${rawUserB}_other` : rawUserB;
          const store = new MemStore();
          const clock = new FixedClock(1_700_000_000_000);
          const engine = new MemoryEngine({
            clock,
            store,
            redactor: new RegexPiiRedactor(),
            redactPii: false,
          });

          const first = engine.addMemory({
            userId: userA,
            content: items[0] ?? 'hello',
            ttlSeconds,
          });
          const dup = engine.addMemory({
            userId: userA,
            content: items[0] ?? 'hello',
            ttlSeconds,
          });
          expect(first.ok).toBe(true);
          expect(dup.ok).toBe(true);
          if (first.ok && dup.ok) {
            expect(dup.value.id).toBe(first.value.id);
          }

          for (const content of items.slice(1)) {
            engine.addMemory({ userId: userA, content, ttlSeconds });
          }
          engine.addMemory({ userId: userB, content: 'USER_B_PRIVATE_SECRET' });

          const recallA = engine.recallContext({ userId: userA, maxChars, limit: 50 });
          expect(recallA.ok).toBe(true);
          if (recallA.ok) {
            expect(recallA.value.totalChars).toBeLessThanOrEqual(maxChars);
            expect(recallA.value.contextBlock).not.toContain('USER_B_PRIVATE_SECRET');
          }

          clock.advanceSeconds(ttlSeconds + 1);
          const afterExpiryA = engine.recallContext({ userId: userA, maxChars, limit: 50 });
          expect(afterExpiryA.ok).toBe(true);
          if (afterExpiryA.ok) {
            expect(afterExpiryA.value.memories).toHaveLength(0);
          }

          const stillB = engine.recallContext({ userId: userB, maxChars: 1000, limit: 50 });
          expect(stillB.ok).toBe(true);
          if (stillB.ok) {
            expect(stillB.value.memories).toHaveLength(1);
          }
        },
      ),
      { seed: REPLAY_SEED, numRuns: 100 },
    );
  });
});
