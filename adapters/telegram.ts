import type { MemoryEngine } from '../src/core/engine.js';

export interface TelegramConfig {
  readonly botToken: string;
}

export interface TelegramUpdate {
  readonly chatId: number | string;
  readonly text: string;
}

export interface TelegramReply {
  readonly chatId: number | string;
  readonly text: string;
}

/**
 * Reads TELEGRAM_BOT_TOKEN strictly from environment variables (never hardcoded).
 */
export function resolveTelegramToken(
  env: Record<string, string | undefined> = process.env,
): string {
  const token = env['TELEGRAM_BOT_TOKEN']?.trim();
  if (!token) {
    throw new Error('TELEGRAM_BOT_TOKEN environment variable is required');
  }
  return token;
}

export function toTelegramUserId(chatId: number | string): string {
  const digits = String(chatId).replace(/[^a-zA-Z0-9_-]/g, '');
  if (!digits) {
    throw new Error('Invalid Telegram chatId');
  }
  return `tg_${digits}`;
}

export function createTelegramMessageHandler(engine: MemoryEngine) {
  return async function handleTelegramUpdate(update: TelegramUpdate): Promise<TelegramReply> {
    const userId = toTelegramUserId(update.chatId);
    const trimmed = update.text.trim();

    if (trimmed.startsWith('/remember ')) {
      const content = trimmed.slice('/remember '.length).trim();
      const res = engine.addMemory({ userId, content, source: 'telegram', tags: ['telegram'] });
      if (!res.ok) {
        return { chatId: update.chatId, text: `Could not save memory: ${res.error.message}` };
      }
      return { chatId: update.chatId, text: `Saved memory (${res.value.id}).` };
    }

    if (trimmed.startsWith('/recall')) {
      const query = trimmed.slice('/recall'.length).trim();
      const res = engine.recallContext({ userId, query, maxChars: 2000, limit: 5 });
      if (!res.ok) {
        return { chatId: update.chatId, text: `Recall failed: ${res.error.message}` };
      }
      return {
        chatId: update.chatId,
        text: res.value.memories.length > 0 ? res.value.contextBlock : 'No matching memories found.',
      };
    }

    if (trimmed === '/export') {
      const res = engine.exportUserMemoriesMarkdown(userId);
      if (!res.ok) {
        return { chatId: update.chatId, text: `Export failed: ${res.error.message}` };
      }
      return { chatId: update.chatId, text: res.value.markdown };
    }

    const recalled = engine.recallContext({ userId, query: trimmed, maxChars: 2000, limit: 5 });
    const context = recalled.ok ? recalled.value.contextBlock : '';
    engine.addMemory({ userId, content: trimmed, source: 'telegram', tags: ['telegram'] });
    return {
      chatId: update.chatId,
      text: context ? `Context:\n${context}` : 'Saved your message to memory.',
    };
  };
}
