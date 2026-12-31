import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import type { AppConfig } from '../config.js';
import { generateOpaqueToken, safeEqual } from '../crypto.js';
import type { OcryxDatabase, UserRecord } from '../db.js';
import { logger } from '../logger.js';
import {
  type AuthenticatedRequest,
  clearSessionCookie,
  extractSessionToken,
  parseCookies,
  requireAuth,
  setSessionCookie,
} from '../middleware/auth.js';

const OAUTH_STATE_COOKIE = 'ocryx_oauth_state';
const OAUTH_VERIFIER_COOKIE = 'ocryx_oauth_verifier';

export interface VerifiedGoogleIdentity {
  googleSub: string;
  email: string;
  name: string;
  picture?: string | null;
}

export type GoogleTokenVerifier = (
  idToken: string,
  expectedClientId: string
) => Promise<VerifiedGoogleIdentity>;

/**
 * Verifies a Google ID token via Google's official tokeninfo endpoint.
 * Confirms audience matches GOOGLE_CLIENT_ID and email is verified.
 */
export async function verifyGoogleIdToken(
  idToken: string,
  expectedClientId: string
): Promise<VerifiedGoogleIdentity> {
  const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`;
  const res = await fetch(url, { method: 'GET' });
  if (!res.ok) {
    throw new Error('Google ID token verification failed.');
  }
  const data = (await res.json()) as {
    sub?: string;
    aud?: string;
    email?: string;
    email_verified?: string | boolean;
    name?: string;
    picture?: string;
  };
  if (!data.sub || !data.email) {
    throw new Error('Google ID token missing required identity fields.');
  }
  if (expectedClientId && data.aud !== expectedClientId) {
    throw new Error('Google ID token audience mismatch.');
  }
  const verified = data.email_verified === true || data.email_verified === 'true';
  if (!verified) {
    throw new Error('Google account email is not verified.');
  }
  return {
    googleSub: data.sub,
    email: data.email,
    name: data.name?.trim() || data.email.split('@')[0] || 'OCRYX User',
    picture: data.picture ?? null,
  };
}

function serializeUser(user: UserRecord) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    picture: user.picture,
    defaultProvider: user.defaultProvider,
    settingsVersion: user.settingsVersion,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

function setTempOAuthCookie(res: ResponseLike, name: string, value: string, isProd: boolean) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/api/auth/google',
    'Max-Age=600',
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (isProd) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

function clearTempOAuthCookie(res: ResponseLike, name: string, isProd: boolean) {
  const parts = [
    `${name}=`,
    'Path=/api/auth/google',
    'Max-Age=0',
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (isProd) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

interface ResponseLike {
  append(name: string, value: string): unknown;
}

const idTokenSchema = z.object({
  idToken: z.string().min(20, 'Valid Google ID token is required.'),
  /** Optional flag for Chrome extension clients that authenticate via Bearer token. */
  returnBearerToken: z.boolean().optional(),
});

export function createAuthRouter(
  config: AppConfig,
  db: OcryxDatabase,
  verifier: GoogleTokenVerifier = verifyGoogleIdToken
): Router {
  const router = Router();
  const isProd = config.nodeEnv === 'production';

  const isGoogleOAuthConfigured = Boolean(
    config.google.clientId && config.google.clientSecret
  );
  const isGoogleTokenConfigured = Boolean(config.google.clientId);

  router.get('/auth/config', (_req, res) => {
    res.json({
      googleConfigured: isGoogleTokenConfigured,
      googleOAuthConfigured: isGoogleOAuthConfigured,
      googleClientId: config.google.clientId || null,
    });
  });

  router.get('/auth/me', (req, res) => {
    const authReq = req as AuthenticatedRequest;
    if (!authReq.user) {
      res.json({ authenticated: false, user: null });
      return;
    }
    res.json({
      authenticated: true,
      user: serializeUser(authReq.user),
    });
  });

  /**
   * Starts Google OAuth 2.0 Authorization Code flow with PKCE & CSRF state protection.
   */
  router.get('/auth/google/start', (_req, res) => {
    if (!isGoogleOAuthConfigured) {
      res.status(503).json({
        error: {
          code: 'GOOGLE_OAUTH_NOT_CONFIGURED',
          message:
            'Google OAuth is not configured on this server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in the backend environment.',
        },
      });
      return;
    }

    const state = generateOpaqueToken(24);
    const codeVerifier = generateOpaqueToken(32);
    const codeChallenge = crypto
      .createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');

    setTempOAuthCookie(res, OAUTH_STATE_COOKIE, state, isProd);
    setTempOAuthCookie(res, OAUTH_VERIFIER_COOKIE, codeVerifier, isProd);

    const params = new URLSearchParams({
      client_id: config.google.clientId,
      redirect_uri: config.google.redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      access_type: 'online',
      prompt: 'select_account',
    });

    res.redirect(302, `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  });

  /**
   * Google OAuth 2.0 callback handler.
   * Exchanges authorization code + PKCE verifier, verifies ID token, creates session cookie.
   */
  router.get('/auth/google/callback', async (req, res) => {
    const redirectFail = (reason: string) => {
      clearTempOAuthCookie(res, OAUTH_STATE_COOKIE, isProd);
      clearTempOAuthCookie(res, OAUTH_VERIFIER_COOKIE, isProd);
      res.redirect(302, `${config.frontendUrl}/settings?auth_error=${encodeURIComponent(reason)}`);
    };

    if (!isGoogleOAuthConfigured) {
      redirectFail('oauth_not_configured');
      return;
    }

    const { code, state, error } = req.query as Record<string, string | undefined>;
    if (error) {
      redirectFail('google_denied');
      return;
    }

    const cookies = parseCookies(req.headers.cookie);
    const expectedState = cookies[OAUTH_STATE_COOKIE] ?? '';
    const codeVerifier = cookies[OAUTH_VERIFIER_COOKIE] ?? '';

    if (!code || !state || !expectedState || !safeEqual(state, expectedState)) {
      redirectFail('invalid_state');
      return;
    }

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: config.google.clientId,
          client_secret: config.google.clientSecret,
          redirect_uri: config.google.redirectUri,
          grant_type: 'authorization_code',
          code_verifier: codeVerifier,
        }),
      });

      if (!tokenRes.ok) {
        redirectFail('token_exchange_failed');
        return;
      }

      const tokenJson = (await tokenRes.json()) as { id_token?: string };
      if (!tokenJson.id_token) {
        redirectFail('missing_id_token');
        return;
      }

      const identity = await verifier(tokenJson.id_token, config.google.clientId);
      const { user, isNewUser } = db.upsertGoogleUser({
        ...identity,
        defaultProvider: config.defaultProvider,
      });
      const session = db.createSession(user.id, config.sessionTtlMs, req.headers['user-agent']);

      clearTempOAuthCookie(res, OAUTH_STATE_COOKIE, isProd);
      clearTempOAuthCookie(res, OAUTH_VERIFIER_COOKIE, isProd);
      setSessionCookie(res, session.rawToken, config);

      logger.info('google_login_success', { isNewUser, userId: user.id });
      res.redirect(302, `${config.frontendUrl}/settings?signed_in=1`);
    } catch {
      logger.warn('google_oauth_callback_failed');
      redirectFail('verification_failed');
    }
  });

  /**
   * Direct Google ID-token sign-in (supports Google Identity Services button and Chrome extension).
   */
  router.post('/auth/google/token', async (req, res) => {
    if (!isGoogleTokenConfigured) {
      res.status(503).json({
        error: {
          code: 'GOOGLE_AUTH_NOT_CONFIGURED',
          message:
            'Google authentication is not configured. Set GOOGLE_CLIENT_ID on the backend server.',
        },
      });
      return;
    }

    const parsed = idTokenSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid authentication payload.',
        },
      });
      return;
    }

    try {
      const identity = await verifier(parsed.data.idToken, config.google.clientId);
      const { user, isNewUser } = db.upsertGoogleUser({
        ...identity,
        defaultProvider: config.defaultProvider,
      });
      const session = db.createSession(user.id, config.sessionTtlMs, req.headers['user-agent']);

      setSessionCookie(res, session.rawToken, config);
      logger.info('google_token_login_success', { isNewUser, userId: user.id });

      res.status(isNewUser ? 201 : 200).json({
        authenticated: true,
        isNewUser,
        user: serializeUser(user),
        expiresAt: session.expiresAt,
        ...(parsed.data.returnBearerToken ? { sessionToken: session.rawToken } : {}),
      });
    } catch {
      logger.warn('google_token_verification_failed');
      res.status(401).json({
        error: {
          code: 'INVALID_GOOGLE_TOKEN',
          message: 'Could not verify the provided Google identity token.',
        },
      });
    }
  });

  router.post('/auth/refresh', requireAuth, (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const token = authReq.sessionToken ?? extractSessionToken(req);
    if (!token) {
      res.status(401).json({
        error: { code: 'AUTH_REQUIRED', message: 'Active session not found.' },
      });
      return;
    }
    const refreshed = db.refreshSession(token, config.sessionTtlMs);
    if (!refreshed) {
      clearSessionCookie(res, config);
      res.status(401).json({
        error: { code: 'SESSION_EXPIRED', message: 'Session has expired. Please sign in again.' },
      });
      return;
    }
    setSessionCookie(res, token, config);
    res.json({
      ok: true,
      expiresAt: refreshed.expiresAt,
      user: serializeUser(authReq.user!),
    });
  });

  router.post('/auth/logout', (req, res) => {
    const token = extractSessionToken(req);
    if (token) {
      db.deleteSession(token);
    }
    clearSessionCookie(res, config);
    res.json({ ok: true, authenticated: false });
  });

  return router;
}
