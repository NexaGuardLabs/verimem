import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  AgentIdSchema,
  ContentSchema,
  ImportanceSchema,
  TagsArraySchema,
  UserIdSchema,
} from '../contracts/memory.schema.js';
import type { MemoryEngine } from '../core/engine.js';

export function createMcpServer(engine: MemoryEngine): McpServer {
  const server = new McpServer({
    name: 'verimem',
    version: '1.0.0',
  });

  server.tool(
    'memory_save',
    'Save a persistent memory for a user with optional tags, importance (1-5), and TTL.',
    {
      userId: UserIdSchema,
      agentId: AgentIdSchema.optional(),
      content: ContentSchema,
      tags: TagsArraySchema.optional(),
      importance: ImportanceSchema.optional(),
      ttlSeconds: z.number().int().positive().optional(),
    },
    async (args) => {
      const result = engine.addMemory(args);
      if (!result.ok) {
        return {
          isError: true,
          content: [{ type: 'text', text: JSON.stringify(result.error, null, 2) }],
        };
      }
      return {
        content: [{ type: 'text', text: JSON.stringify(result.value, null, 2) }],
      };
    },
  );

  server.tool(
    'memory_recall',
    'Recall relevant memories for a user within a strict character budget.',
    {
      userId: UserIdSchema,
      agentId: AgentIdSchema.optional(),
      query: z.string().trim().max(1000).optional(),
      limit: z.number().int().min(1).max(100).optional(),
      maxChars: z.number().int().min(1).max(50000).optional(),
      tags: TagsArraySchema.optional(),
    },
    async (args) => {
      const result = engine.recallContext(args);
      if (!result.ok) {
        return {
          isError: true,
          content: [{ type: 'text', text: JSON.stringify(result.error, null, 2) }],
        };
      }
      return {
        content: [{ type: 'text', text: JSON.stringify(result.value, null, 2) }],
      };
    },
  );

  server.tool(
    'memory_forget',
    'Soft-delete a specific memory by ID for a given user.',
    {
      id: z.string().trim().min(1),
      userId: UserIdSchema,
    },
    async (args) => {
      const result = engine.forgetMemory(args);
      if (!result.ok) {
        return {
          isError: true,
          content: [{ type: 'text', text: JSON.stringify(result.error, null, 2) }],
        };
      }
      return {
        content: [{ type: 'text', text: JSON.stringify(result.value, null, 2) }],
      };
    },
  );

  server.tool(
    'memory_stats',
    'Get memory statistics (active, expired, deleted counts and average importance) for a user.',
    {
      userId: UserIdSchema,
    },
    async ({ userId }) => {
      const result = engine.getStats(userId);
      if (!result.ok) {
        return {
          isError: true,
          content: [{ type: 'text', text: JSON.stringify(result.error, null, 2) }],
        };
      }
      return {
        content: [{ type: 'text', text: JSON.stringify(result.value, null, 2) }],
      };
    },
  );

  return server;
}

export async function startMcpStdioServer(engine: MemoryEngine): Promise<void> {
  const server = createMcpServer(engine);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
