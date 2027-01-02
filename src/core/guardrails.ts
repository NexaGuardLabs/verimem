import type { MemoryFlag, MemoryRecord } from '../contracts/memory.schema.js';

const SECRET_PATTERNS: ReadonlyArray<RegExp> = [
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/,
  /\bsk-[a-zA-Z0-9_-]{16,}\b/,
  /\bgh[pousr]_[a-zA-Z0-9]{20,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bAIza[0-9A-Za-z\-_]{35}\b/,
  /\beyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\b/,
  /\b(password|passwd|pwd|secret|api_key|apikey|token|access_token)\s*[:=]\s*["']?(?!\[REDACTED_)([^\s"',;]{4,})["']?/i,
];

const JUNK_WORDS = new Set(['ok', 'okay', 'test', 'testing', 'asdf', 'qwerty', 'none', 'null', 'na', 'n/a', 'hi', 'hello']);

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'to', 'of', 'in', 'on', 'at', 'for',
  'with', 'and', 'or', 'that', 'this', 'it', 'by', 'from', 'as', 'user', 'prefers', 'uses', 'has', 'have',
]);

const NEGATION_REGEX = /\b(not|never|no|don't|doesn't|didn't|won't|avoid|avoids|hate|hates|dislike|dislikes|disabled|disable|stop|stopped)\b/i;

export function hasUnredactedSecret(text: string): boolean {
  return SECRET_PATTERNS.some((re) => re.test(text));
}

export function isJunkContent(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length === 0) return true;
  if (JUNK_WORDS.has(trimmed.toLowerCase())) return true;
  // Reject strings with fewer than 3 Unicode letters or digits (e.g. "...", "???", "ab")
  const alnumMatches = trimmed.match(/[\p{L}\p{N}]/gu);
  if (!alnumMatches || alnumMatches.length < 3) return true;
  // Reject single-character repeated spam like "aaaaaaaaaa"
  const compact = trimmed.replace(/\s+/g, '');
  if (compact.length >= 4 && new Set(compact.toLowerCase()).size === 1) return true;
  return false;
}

function tokenizeNormalized(text: string): Set<string> {
  const tokens = text
    .normalize('NFC')
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}_]+/u)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  return new Set(tokens);
}

/**
 * Detects near-duplicates and potential contradictions against existing active memories
 * without modifying or deleting any existing records.
 */
export function detectMemoryFlags(
  newContent: string,
  existingRecords: readonly MemoryRecord[],
): MemoryFlag[] {
  const flags: MemoryFlag[] = [];
  const newTokens = tokenizeNormalized(newContent);
  if (newTokens.size === 0) return flags;

  const newHasNegation = NEGATION_REGEX.test(newContent);

  for (const existing of existingRecords) {
    if (existing.content === newContent) continue;
    const oldTokens = tokenizeNormalized(existing.content);
    if (oldTokens.size === 0) continue;

    let overlap = 0;
    for (const tok of newTokens) {
      if (oldTokens.has(tok)) overlap += 1;
    }
    const union = newTokens.size + oldTokens.size - overlap;
    const jaccard = union > 0 ? overlap / union : 0;
    const oldHasNegation = NEGATION_REGEX.test(existing.content);

    if (newHasNegation !== oldHasNegation && overlap >= 2) {
      flags.push({
        type: 'contradiction',
        existingId: existing.id,
        similarity: Number(jaccard.toFixed(3)),
        reason: `Potential contradiction with memory ${existing.id} (shared topic tokens with opposite polarity)`,
      });
    } else if (jaccard >= 0.75) {
      flags.push({
        type: 'near_duplicate',
        existingId: existing.id,
        similarity: Number(jaccard.toFixed(3)),
        reason: `Near-duplicate of memory ${existing.id} (similarity ${jaccard.toFixed(2)})`,
      });
    }
  }

  return flags;
}

/**
 * Neutralizes control characters, newlines, and HTML/LLM boundary markers inside
 * stored memory content so untrusted data cannot break out of the memory block.
 */
export function sanitizeUntrustedMemoryText(content: string): string {
  return content
    .replace(/[\r\n\u0000-\u001f\u007f]+/g, ' ')
    .replace(/<!--/g, '&lt;!--')
    .replace(/-->/g, '--&gt;')
    .replace(/<\|/g, '&lt;|')
    .replace(/\|>/g, '|&gt;')
    .trim();
}
