import type { NextFunction, Request, Response } from 'express';
import type { AppConfig } from '../config.js';
import type { OcryxRepository, UserRecord } from '../db/repository.js';

export const SESSION_COOKIE_NAME = 'ocryx_session';
export const ACCOUNTS_COOKIE_NAME = 'ocryx_accounts';
export const MAX_SAVED_ACCOUNTS = 5;

export interface AuthenticatedRequest extends Request {
  user?: UserRecord;
  sessionToken?: string;
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function extractSessionToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token.length >= 16) return token;
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  return cookieToken && cookieToken.length >= 16 ? cookieToken : null;
}

function resolveCookieSameSite(config: AppConfig): 'Lax' | 'None' {
  return config.nodeEnv === 'production' && config.cookieSameSite === 'None' ? 'None' : 'Lax';
}

export function setSessionCookie(
  res: Response,
  token: string,
  config: AppConfig
): void {
  const maxAgeSec = Math.floor(config.sessionTtlMs / 1000);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
    `SameSite=${resolveCookieSameSite(config)}`,
  ];
  if (config.nodeEnv === 'production') {
    parts.push('Secure');
  }
  res.append('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res: Response, config: AppConfig): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    `SameSite=${resolveCookieSameSite(config)}`,
  ];
  if (config.nodeEnv === 'production') {
    parts.push('Secure');
  }
  res.append('Set-Cookie', parts.join('; '));
}

export function extractAccountTokens(req: Request): string[] {
  const cookies = parseCookies(req.headers.cookie);
  const raw = cookies[ACCOUNTS_COOKIE_NAME] ?? '';
  const list = raw
    .split(',')
    .map((t) => t.trim())
    .filter((t) => t.length >= 16);
  const active = extractSessionToken(req);
  if (active && !list.includes(active)) {
    list.unshift(active);
  }
  return Array.from(new Set(list)).slice(0, MAX_SAVED_ACCOUNTS);
}

export function setAccountsCookie(
  res: Response,
  tokens: string[],
  config: AppConfig
): void {
  const deduped = Array.from(new Set(tokens.filter((t) => t.length >= 16))).slice(
    0,
    MAX_SAVED_ACCOUNTS
  );
  const maxAgeSec = deduped.length > 0 ? Math.floor(config.sessionTtlMs / 1000) : 0;
  const parts = [
    `${ACCOUNTS_COOKIE_NAME}=${encodeURIComponent(deduped.join(','))}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
    `SameSite=${resolveCookieSameSite(config)}`,
  ];
  if (config.nodeEnv === 'production') {
    parts.push('Secure');
  }
  res.append('Set-Cookie', parts.join('; '));
}

export function createOptionalAuth(repo: OcryxRepository) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = extractSessionToken(req);
      if (token) {
        const session = await repo.getSessionWithUser(token);
        if (session) {
          (req as AuthenticatedRequest).user = session.user;
          (req as AuthenticatedRequest).sessionToken = token;
        }
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authReq = req as AuthenticatedRequest;
  if (!authReq.user) {
    res.status(401).json({
      error: {
        code: 'AUTH_REQUIRED',
        message: 'Authentication required. Please sign in with Google to access this resource.',
      },
    });
    return;
  }
  next();
}
