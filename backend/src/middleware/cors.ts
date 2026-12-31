import type { NextFunction, Request, Response } from 'express';

/**
 * Strict CORS middleware supporting session cookies (`credentials: true`)
 * strictly for explicitly allowed origins and Chrome extension origins.
 * In development, also permits localhost origins.
 */
export function createCorsMiddleware(allowedOrigins: string[], nodeEnv: string) {
  const allowSet = new Set(allowedOrigins);

  return (req: Request, res: Response, next: NextFunction): void => {
    const origin = req.headers.origin;
    if (origin) {
      const isExtension = /^chrome-extension:\/\/[a-p]{32}$/.test(origin);
      const isLocalDev =
        nodeEnv !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

      if (allowSet.has(origin) || isExtension || isLocalDev) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, X-Client-Id, X-Provider-Api-Key'
        );
        res.setHeader('Access-Control-Max-Age', '600');
      } else if (req.method === 'OPTIONS') {
        res.status(403).json({
          error: {
            code: 'CORS_ORIGIN_DENIED',
            message: 'Origin is not permitted by CORS policy.',
          },
        });
        return;
      }
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  };
}
