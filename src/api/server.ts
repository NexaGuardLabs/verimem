import cors from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import type { ContractError, Result } from '../contracts/memory.schema.js';
import type { MemoryEngine } from '../core/engine.js';

export interface ServerOptions {
  readonly apiKey?: string | undefined;
  readonly corsOrigin?: string | undefined;
  readonly rateLimitWindowMs?: number | undefined;
  readonly rateLimitMax?: number | undefined;
}

export interface ServeConfig {
  readonly host: string;
  readonly port: number;
  readonly apiKey?: string | undefined;
  readonly corsOrigin?: string | undefined;
  readonly rateLimitWindowMs?: number | undefined;
  readonly rateLimitMax?: number | undefined;
}

export function resolveServeConfig(
  env: Record<string, string | undefined>,
): Result<ServeConfig> {
  const host = env['HOST']?.trim() || '127.0.0.1';
  const port = Number(env['PORT'] ?? '3456');
  const apiKey = env['VERIMEM_API_KEY']?.trim() || undefined;
  const corsOrigin = env['CORS_ORIGIN']?.trim() || undefined;
  const rateLimitWindowMs = env['RATE_LIMIT_WINDOW_MS']
    ? Number(env['RATE_LIMIT_WINDOW_MS'])
    : undefined;
  const rateLimitMax = env['RATE_LIMIT_MAX'] ? Number(env['RATE_LIMIT_MAX']) : undefined;

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return {
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: `Invalid PORT: ${env['PORT'] ?? ''}`,
      },
    };
  }

  if (host !== '127.0.0.1' && !apiKey) {
    return {
      ok: false,
      error: {
        code: 'UNAUTHORIZED',
        message: `Refusing to bind to ${host} without VERIMEM_API_KEY configured`,
      },
    };
  }

  return {
    ok: true,
    value: {
      host,
      port,
      apiKey,
      corsOrigin,
      rateLimitWindowMs,
      rateLimitMax,
    },
  };
}

function statusForError(error: ContractError): number {
  switch (error.code) {
    case 'VALIDATION_ERROR':
      return 400;
    case 'UNAUTHORIZED':
      return 401;
    case 'NOT_FOUND':
      return 404;
    case 'INTERNAL_ERROR':
      return 500;
  }
}

function sendResult<T>(res: Response, result: Result<T>, successStatus = 200): void {
  if (result.ok) {
    res.status(successStatus).json({ ok: true, data: result.value });
    return;
  }
  res.status(statusForError(result.error)).json({
    ok: false,
    error: result.error,
  });
}

export function createApp(engine: MemoryEngine, options: ServerOptions = {}): Express {
  const app = express();

  app.use(helmet());
  if (options.corsOrigin && options.corsOrigin.trim().length > 0) {
    app.use(
      cors({
        origin: options.corsOrigin.trim(),
      }),
    );
  }
  app.use(express.json({ limit: '1mb' }));

  app.use(
    rateLimit({
      windowMs: options.rateLimitWindowMs ?? 60_000,
      max: options.rateLimitMax ?? 120,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );

  // Public health check for Docker / load balancers
  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true, status: 'healthy', service: 'verimem' });
  });

  // Optional Bearer token authentication for /v1/*
  if (options.apiKey && options.apiKey.trim().length > 0) {
    const expected = `Bearer ${options.apiKey.trim()}`;
    app.use('/v1', (req: Request, res: Response, next: NextFunction) => {
      const authHeader = req.headers.authorization;
      if (authHeader !== expected) {
        res.status(401).json({
          ok: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Missing or invalid Bearer token',
          },
        });
        return;
      }
      next();
    });
  }

  app.post('/v1/memory/add', (req: Request, res: Response) => {
    const result = engine.addMemory(req.body);
    sendResult(res, result, 201);
  });

  app.post('/v1/memory/context', (req: Request, res: Response) => {
    const result = engine.recallContext(req.body);
    sendResult(res, result, 200);
  });

  app.patch('/v1/memory/:id', (req: Request, res: Response) => {
    const idParam = req.params['id'];
    const id = typeof idParam === 'string' ? idParam : '';
    const result = engine.updateMemory(id, req.body);
    sendResult(res, result, 200);
  });

  app.delete('/v1/memory/:id', (req: Request, res: Response) => {
    const idParam = req.params['id'];
    const id = typeof idParam === 'string' ? idParam : '';
    const queryUserId = req.query['userId'];
    const bodyUserId =
      typeof req.body === 'object' && req.body !== null && 'userId' in req.body
        ? (req.body as { userId?: unknown }).userId
        : undefined;
    const userId =
      typeof queryUserId === 'string'
        ? queryUserId
        : typeof bodyUserId === 'string'
          ? bodyUserId
          : '';

    const result = engine.forgetMemory({ id, userId });
    sendResult(res, result, 200);
  });

  app.get('/v1/memory/export/:userId', (req: Request, res: Response) => {
    const userIdParam = req.params['userId'];
    const userId = typeof userIdParam === 'string' ? userIdParam : '';
    const result = engine.exportUserMemories(userId);
    sendResult(res, result, 200);
  });

  app.get('/v1/memory/stats/:userId', (req: Request, res: Response) => {
    const userIdParam = req.params['userId'];
    const userId = typeof userIdParam === 'string' ? userIdParam : '';
    const result = engine.getStats(userId);
    sendResult(res, result, 200);
  });

  return app;
}
