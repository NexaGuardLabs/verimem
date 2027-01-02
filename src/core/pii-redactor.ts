import type { PiiRedactor } from './env.js';

const REDACTION_PATTERNS: ReadonlyArray<{ readonly pattern: RegExp; readonly replacement: string }> = [
  // PEM private key blocks
  {
    pattern: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
    replacement: '[REDACTED_PRIVATE_KEY]',
  },
  // OpenAI / Anthropic / Stripe / GitHub / AWS / generic API keys
  { pattern: /\bsk-[a-zA-Z0-9_-]{16,}\b/g, replacement: '[REDACTED_API_KEY]' },
  { pattern: /\bgh[pousr]_[a-zA-Z0-9]{20,}\b/g, replacement: '[REDACTED_GITHUB_TOKEN]' },
  { pattern: /\bAKIA[0-9A-Z]{16}\b/g, replacement: '[REDACTED_AWS_KEY]' },
  { pattern: /\bAIza[0-9A-Za-z\-_]{35}\b/g, replacement: '[REDACTED_GOOGLE_KEY]' },
  // Bearer tokens & JWTs
  { pattern: /\bBearer\s+[a-zA-Z0-9\-._~+/]+=*\b/gi, replacement: 'Bearer [REDACTED_TOKEN]' },
  { pattern: /\beyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\b/g, replacement: '[REDACTED_JWT]' },
  // Key-value password / secret / token assignments
  {
    pattern: /\b(password|passwd|pwd|secret|api_key|apikey|token|access_token)\s*[:=]\s*["']?([^\s"',;]{4,})["']?/gi,
    replacement: '$1=[REDACTED_SECRET]',
  },
  // Credit card numbers (13-19 digits with optional spaces/dashes)
  { pattern: /\b(?:\d[ -]*?){13,19}\b/g, replacement: '[REDACTED_CARD]' },
  // SSN pattern
  { pattern: /\b\d{3}-\d{2}-\d{4}\b/g, replacement: '[REDACTED_SSN]' },
];

export class RegexPiiRedactor implements PiiRedactor {
  redact(text: string): string {
    let result = text;
    for (const { pattern, replacement } of REDACTION_PATTERNS) {
      result = result.replace(pattern, replacement);
    }
    return result;
  }
}

export class NoopPiiRedactor implements PiiRedactor {
  redact(text: string): string {
    return text;
  }
}
