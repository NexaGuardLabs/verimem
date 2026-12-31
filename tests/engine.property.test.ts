import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createTestEngine } from './helpers/test-env.js';

const validUserIdArb = fc.stringMatching(/^[a-zA-Z0-9_-]{3,24}$/);
const validAgentIdArb = fc.stringMatching(/^[a-zA-Z0-9_-]{2,16}$/);
const nonEmptyContentArb = fc
  .string({ minLength: 1, maxLength: 300 })
  .map((s) => s.trim())
  .filter((s) => s.length > 0);

describe('MemoryEngine Property-Based Tests', () => {
  it('Property 1: recallContext NEVER exceeds maxChars for any random set of memories', () => {
    fc.assert(
      fc.property(
        validUserIdArb,
        fc.array(nonEmptyContentArb, { minLength: 1, maxLength: 25 }),
        fc.integer({ min: 1, max: 2000 }),
        (userId, contents, maxChars) => {
          const { engine } = createTestEngine();
          for (const content of contents) {
            engine.addMemory({ userId, content, importance: 3 });
          }

          const recalled = engine.recallContext({ userId, maxChars, limit: 50 });
          expect(recalled.ok).toBe(true);
          if (recalled.ok) {
            expect(recalled.value.totalChars).toBeLessThanOrEqual(maxChars);
            expect(recalled.value.contextBlock.length).toBeLessThanOrEqual(maxChars);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('Property 2: adding identical content N times always results in exactly 1 stored record per (userId, agentId)', () => {
    fc.assert(
      fc.property(
        validUserIdArb,
        validAgentIdArb,
        nonEmptyContentArb,
        fc.integer({ min: 2, max: 15 }),
        (userId, agentId, content, repeatCount) => {
          const { engine, store, clock } = createTestEngine();

          for (let i = 0; i < repeatCount; i++) {
            clock.advanceSeconds(1);
            const res = engine.addMemory({ userId, agentId, content, importance: 3 });
            expect(res.ok).toBe(true);
          }

          expect(store.countAll()).toBe(1);
          const stats = engine.getStats(userId);
          expect(stats.ok).toBe(true);
          if (stats.ok) {
            expect(stats.value.totalActive).toBe(1);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('Property 3: strict tenant isolation — memories added for userA NEVER appear in recall for userB', () => {
    fc.assert(
      fc.property(
        validUserIdArb,
        validUserIdArb,
        fc.array(nonEmptyContentArb, { minLength: 1, maxLength: 10 }),
        (userA, userB, contents) => {
          fc.pre(userA !== userB);
          const { engine } = createTestEngine();

          for (const content of contents) {
            engine.addMemory({ userId: userA, content });
          }

          const recallB = engine.recallContext({ userId: userB, limit: 100 });
          expect(recallB.ok).toBe(true);
          if (recallB.ok) {
            expect(recallB.value.memories.length).toBe(0);
            expect(recallB.value.contextBlock).toBe('');
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
