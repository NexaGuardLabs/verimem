import { describe, expect, it } from 'vitest';
import {
  createTelegramMessageHandler,
  resolveTelegramToken,
  toTelegramUserId,
} from '../adapters/telegram.js';
import { MemoryEngine } from '../src/core/engine.js';
import { RegexPiiRedactor } from '../src/core/pii-redactor.js';
import { SqliteMemoryStore } from '../src/core/sqlite-store.js';
import { FixedClock } from './helpers/test-env.js';

describe('Telegram Adapter (Mocked, Env-Only Token)', () => {
  it('reads TELEGRAM_BOT_TOKEN strictly from env and throws if missing', () => {
    expect(() => resolveTelegramToken({})).toThrow('TELEGRAM_BOT_TOKEN');
    expect(resolveTelegramToken({ TELEGRAM_BOT_TOKEN: '123:env-token' })).toBe('123:env-token');
  });

  it('isolates users by tg_<chatId> across remember, recall, and export', async () => {
    expect(toTelegramUserId(987654)).toBe('tg_987654');

    const store = new SqliteMemoryStore(':memory:');
    const engine = new MemoryEngine({
      clock: new FixedClock(1_700_000_000_000),
      store,
      redactor: new RegexPiiRedactor(),
      redactPii: false,
    });
    const handle = createTelegramMessageHandler(engine);

    const r1 = await handle({ chatId: 111, text: '/remember Alice prefers TypeScript' });
    expect(r1.text).toContain('Saved memory');

    await handle({ chatId: 222, text: '/remember BOB_SECRET_TELEGRAM' });

    const recallAlice = await handle({ chatId: 111, text: '/recall TypeScript' });
    expect(recallAlice.text).toContain('Alice prefers TypeScript');
    expect(recallAlice.text).not.toContain('BOB_SECRET_TELEGRAM');

    const expAlice = await handle({ chatId: 111, text: '/export' });
    expect(expAlice.text).toContain('tg_111');
    expect(expAlice.text).toContain('**Source:** telegram');
    expect(expAlice.text).not.toContain('BOB_SECRET_TELEGRAM');

    store.close();
  });
});
