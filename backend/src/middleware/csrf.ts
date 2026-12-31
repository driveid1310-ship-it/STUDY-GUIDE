import type { NextFunction, Request, Response } from 'express';
import { SESSION_COOKIE_NAME, parseCookies } from './auth.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function isAllowedOrigin(origin: string, allowSet: Set<string>, nodeEnv: string): boolean {
  if (allowSet.has(origin)) return true;
  if (/^chrome-extension:\/\/[a-p]{32}$/.test(origin)) return true;
  if (
    nodeEnv !== 'production' &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
  ) {
    return true;
  }
  return false;
}

/**
 * Defense-in-depth CSRF protection for cookie-authenticated state-changing requests.
 *
 * Bearer-token requests (e.g. Chrome extension) are exempt because Authorization headers
 * are never sent ambiently by browsers on cross-site requests.
 * Cookie-authenticated POST/PUT/PATCH/DELETE requests that include an Origin header
 * must match the explicit allowlist.
 */
export function createCsrfOriginGuard(allowedOrigins: string[], nodeEnv: string) {
  const allowSet = new Set(allowedOrigins);

  return (req: Request, res: Response, next: NextFunction): void => {
    if (!MUTATING_METHODS.has(req.method)) {
      next();
      return;
    }

    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      next();
      return;
    }

    const cookies = parseCookies(req.headers.cookie);
    if (!cookies[SESSION_COOKIE_NAME]) {
      next();
      return;
    }

    const origin = req.headers.origin;
    if (typeof origin === 'string' && origin.length > 0) {
      if (!isAllowedOrigin(origin, allowSet, nodeEnv)) {
        res.status(403).json({
          error: {
            code: 'CSRF_ORIGIN_DENIED',
            message: 'Cross-site request blocked by origin verification.',
          },
        });
        return;
      }
      next();
      return;
    }

    // Fallback: verify Referer origin if Origin header is absent
    const referer = req.headers.referer;
    if (typeof referer === 'string' && referer.length > 0) {
      try {
        const refOrigin = new URL(referer).origin;
        if (!isAllowedOrigin(refOrigin, allowSet, nodeEnv)) {
          res.status(403).json({
            error: {
              code: 'CSRF_ORIGIN_DENIED',
              message: 'Cross-site request blocked by referer verification.',
            },
          });
          return;
        }
      } catch {
        res.status(403).json({
          error: {
            code: 'CSRF_ORIGIN_DENIED',
            message: 'Invalid referer header.',
          },
        });
        return;
      }
    }

    next();
  };
}
