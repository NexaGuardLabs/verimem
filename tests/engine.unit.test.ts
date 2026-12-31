import { describe, expect, it } from 'vitest';
import { createTestEngine } from './helpers/test-env.js';

describe('MemoryEngine Unit Tests', () => {
  it('rejects invalid importance (0 or 6), empty content, and oversized/uppercase tags', () => {
    const { engine } = createTestEngine();

    const impZero = engine.addMemory({ userId: 'u1', content: 'valid', importance: 0 });
    expect(impZero.ok).toBe(false);

    const impSix = engine.addMemory({ userId: 'u1', content: 'valid', importance: 6 });
    expect(impSix.ok).toBe(false);

    const emptyContent = engine.addMemory({ userId: 'u1', content: '   ' });
    expect(emptyContent.ok).toBe(false);

    const oversizedTag = engine.addMemory({
      userId: 'u1',
      content: 'valid',
      tags: ['a'.repeat(33)],
    });
    expect(oversizedTag.ok).toBe(false);

    const uppercaseTag = engine.addMemory({
      userId: 'u1',
      content: 'valid',
      tags: ['Preferences'],
    });
    expect(uppercaseTag.ok).toBe(false);

    const tooManyTags = engine.addMemory({
      userId: 'u1',
      content: 'valid',
      tags: Array.from({ length: 16 }, (_, i) => `tag_${i}`),
    });
    expect(tooManyTags.ok).toBe(false);
  });

  it('deduplicates identical content for the same (userId, agentId)', () => {
    const { engine, store, clock } = createTestEngine();

    const first = engine.addMemory({
      userId: 'u1',
      agentId: 'cursor',
      content: 'User prefers TypeScript strict mode',
      importance: 2,
    });
    expect(first.ok).toBe(true);

    clock.advanceSeconds(10);

    const second = engine.addMemory({
      userId: 'u1',
      agentId: 'cursor',
      content: 'User prefers TypeScript strict mode',
      importance: 5,
    });
    expect(second.ok).toBe(true);
    expect(store.countAll()).toBe(1);

    if (first.ok && second.ok) {
      expect(second.value.id).toBe(first.value.id);
      expect(second.value.importance).toBe(5);
      expect(second.value.updatedAt).toBe(first.value.createdAt + 10_000);
    }
  });

  it('expires TTL memories when FixedClock advances', () => {
    const { engine, clock } = createTestEngine();

    const added = engine.addMemory({
      userId: 'u1',
      content: 'Temporary OTP code context',
      ttlSeconds: 60,
    });
    expect(added.ok).toBe(true);

    const beforeExpiry = engine.recallContext({ userId: 'u1' });
    expect(beforeExpiry.ok).toBe(true);
    if (beforeExpiry.ok) {
      expect(beforeExpiry.value.memories.length).toBe(1);
    }

    clock.advanceSeconds(61);

    const afterExpiry = engine.recallContext({ userId: 'u1' });
    expect(afterExpiry.ok).toBe(true);
    if (afterExpiry.ok) {
      expect(afterExpiry.value.memories.length).toBe(0);
    }
  });

  it('redacts PII and secrets when redactPii=true and leaves raw text when false', () => {
    const { engine: redactingEngine } = createTestEngine(true);
    const { engine: rawEngine } = createTestEngine(false);

    const secretInput = 'My OpenAI key is sk-proj-abcdef1234567890abcdef and password=supersecret';

    const redacted = redactingEngine.addMemory({ userId: 'u1', content: secretInput });
    expect(redacted.ok).toBe(true);
    if (redacted.ok) {
      expect(redacted.value.content).not.toContain('sk-proj-abcdef1234567890abcdef');
      expect(redacted.value.content).not.toContain('supersecret');
      expect(redacted.value.content).toContain('[REDACTED_API_KEY]');
    }

    const raw = rawEngine.addMemory({ userId: 'u1', content: secretInput });
    expect(raw.ok).toBe(true);
    if (raw.ok) {
      expect(raw.value.content).toBe(secretInput);
    }
  });

  it('enforces strict user isolation', () => {
    const { engine } = createTestEngine();

    engine.addMemory({ userId: 'user_a', content: 'User A private secret' });
    engine.addMemory({ userId: 'user_b', content: 'User B public note' });

    const recallB = engine.recallContext({ userId: 'user_b' });
    expect(recallB.ok).toBe(true);
    if (recallB.ok) {
      expect(recallB.value.memories.every((m) => m.userId === 'user_b')).toBe(true);
      expect(recallB.value.contextBlock).not.toContain('User A private secret');
    }
  });
});
