import { z } from 'zod';

/**
 * Discriminated union result type so core functions never throw unhandled exceptions.
 */
export type Result<T, E = ContractError> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'INTERNAL_ERROR'
  | 'UNAUTHORIZED';

export interface ContractError {
  readonly code: ErrorCode;
  readonly message: string;
  readonly details?: Record<string, unknown>;
}

const USER_ID_REGEX = /^[a-zA-Z0-9_:\-+]+$/;
const TAG_REGEX = /^[a-z0-9_:\-]+$/;

export const UserIdSchema = z
  .string()
  .trim()
  .min(1, 'userId must be at least 1 character')
  .max(128, 'userId must be at most 128 characters')
  .regex(
    USER_ID_REGEX,
    'userId may only contain alphanumeric characters, underscores, hyphens, colons, or plus signs',
  );

export const AgentIdSchema = z
  .string()
  .trim()
  .min(1, 'agentId must be at least 1 character')
  .max(128, 'agentId must be at most 128 characters')
  .regex(
    USER_ID_REGEX,
    'agentId may only contain alphanumeric characters, underscores, hyphens, colons, or plus signs',
  );

export const TagSchema = z
  .string()
  .trim()
  .min(1, 'Tag must be at least 1 character')
  .max(32, 'Tag must be at most 32 characters')
  .refine((val) => val === val.toLowerCase(), {
    message: 'Tags must be lowercase',
  })
  .refine((val) => TAG_REGEX.test(val), {
    message: 'Tags may only contain lowercase alphanumeric, underscore, colon, or hyphen',
  });

export const TagsArraySchema = z
  .array(TagSchema)
  .max(15, 'At most 15 tags are allowed');

export const ImportanceSchema = z
  .number()
  .int('importance must be an integer')
  .min(1, 'importance must be between 1 and 5')
  .max(5, 'importance must be between 1 and 5');

export const ContentSchema = z
  .string()
  .trim()
  .min(1, 'content must not be empty')
  .max(10000, 'content must be at most 10,000 characters');

export const SourceSchema = z
  .string()
  .trim()
  .min(1, 'source must not be empty')
  .max(128, 'source must be at most 128 characters');

export const AddMemoryInputSchema = z.object({
  userId: UserIdSchema,
  agentId: AgentIdSchema.optional().default('default'),
  content: ContentSchema,
  tags: TagsArraySchema.optional().default([]),
  importance: ImportanceSchema.optional().default(3),
  source: SourceSchema.optional().default('manual'),
  ttlSeconds: z
    .number()
    .int('ttlSeconds must be an integer')
    .positive('ttlSeconds must be a positive integer')
    .optional(),
});

export type AddMemoryInput = z.input<typeof AddMemoryInputSchema>;
export type ValidatedAddMemoryInput = z.output<typeof AddMemoryInputSchema>;

export const RecallContextInputSchema = z.object({
  userId: UserIdSchema,
  agentId: AgentIdSchema.optional(),
  query: z.string().trim().max(1000, 'query must be at most 1,000 characters').optional(),
  limit: z.number().int().min(1).max(100).optional().default(10),
  maxChars: z.number().int().min(1).max(50000).optional().default(4000),
  tags: TagsArraySchema.optional(),
});

export type RecallContextInput = z.input<typeof RecallContextInputSchema>;
export type ValidatedRecallContextInput = z.output<typeof RecallContextInputSchema>;

export const UpdateMemoryInputSchema = z
  .object({
    userId: UserIdSchema,
    content: ContentSchema.optional(),
    tags: TagsArraySchema.optional(),
    importance: ImportanceSchema.optional(),
    ttlSeconds: z
      .number()
      .int('ttlSeconds must be an integer')
      .positive('ttlSeconds must be a positive integer')
      .nullable()
      .optional(),
  })
  .refine(
    (data) =>
      data.content !== undefined ||
      data.tags !== undefined ||
      data.importance !== undefined ||
      data.ttlSeconds !== undefined,
    { message: 'At least one field (content, tags, importance, ttlSeconds) must be provided' },
  );

export type UpdateMemoryInput = z.input<typeof UpdateMemoryInputSchema>;
export type ValidatedUpdateMemoryInput = z.output<typeof UpdateMemoryInputSchema>;

export const ForgetMemoryInputSchema = z.object({
  id: z.string().trim().min(1, 'id is required'),
  userId: UserIdSchema,
});

export type ForgetMemoryInput = z.input<typeof ForgetMemoryInputSchema>;

export interface MemoryFlag {
  readonly type: 'near_duplicate' | 'contradiction';
  readonly existingId: string;
  readonly similarity?: number;
  readonly reason: string;
}

export interface MemoryRecord {
  readonly id: string;
  readonly userId: string;
  readonly agentId: string;
  readonly content: string;
  readonly contentHash: string;
  readonly tags: readonly string[];
  readonly importance: number;
  readonly source: string;
  readonly expiresAt: number | null;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly deletedAt: number | null;
  readonly flags?: readonly MemoryFlag[];
}

export interface ScoredMemory extends MemoryRecord {
  readonly score: number;
}

export interface RecallContextResult {
  readonly memories: readonly ScoredMemory[];
  readonly contextBlock: string;
  readonly totalChars: number;
}

export interface MemoryStats {
  readonly userId: string;
  readonly totalActive: number;
  readonly totalExpired: number;
  readonly totalDeleted: number;
  readonly avgImportance: number;
  readonly agents: readonly string[];
}
