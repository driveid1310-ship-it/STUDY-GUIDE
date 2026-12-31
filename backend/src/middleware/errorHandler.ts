import type { NextFunction, Request, Response } from 'express';
import { logger } from '../logger.js';
import { ProviderError } from '../providers/types.js';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (res.headersSent) {
    return;
  }

  if (err instanceof ProviderError) {
    if (err.code === 'CLIENT_ABORTED') {
      res.status(499).end();
      return;
    }
    logger.warn('provider_error', {
      provider: err.provider,
      code: err.code,
      statusCode: err.statusCode,
    });
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        provider: err.provider,
      },
    });
    return;
  }

  if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body.',
      },
    });
    return;
  }

  if (typeof err === 'object' && err !== null && 'type' in err && (err as { type?: string }).type === 'entity.too.large') {
    res.status(413).json({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request payload exceeds the maximum allowed size.',
      },
    });
    return;
  }

  logger.error('unhandled_error', {
    errorType: err instanceof Error ? err.name : 'UnknownError',
  });

  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred.',
    },
  });
}
