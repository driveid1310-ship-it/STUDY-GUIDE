import type { QuotaSnapshot } from '../middleware/rateLimit.js';
import { hashTokenWeb } from './webCrypto.js';

interface WindowBucket {
  count: number;
  resetAt: number;
}

interface DailyBucket {
  day: string;
  count: number;
}

/**
 * Isolate-scoped non-content rate limiter and daily quota tracker for Cloudflare Workers.
 * Zero `node:*` imports. Stores only hashed client IDs and integer counters.
 *
 * NOTE: On Workers Free without Durable Objects, counters are per-isolate (not globally
 * shared across edge PoPs). Cloudflare's built-in WAF/DDoS protection handles edge-level bursts.
 */
export class WorkerUsageLimiter {
  private readonly windows = new Map<string, WindowBucket>();
  private readonly daily = new Map<string, DailyBucket>();

  constructor(
    private readonly windowMs: number,
    private readonly maxPerWindow: number,
    private readonly dailyQuota: number
  ) {}

  async getClientKey(request: Request): Promise<string> {
    const clientIdHeader = request.headers.get('x-client-id');
    const clientId =
      clientIdHeader && /^[a-zA-Z0-9_-]{8,64}$/.test(clientIdHeader) ? clientIdHeader : '';
    const ip =
      request.headers.get('cf-connecting-ip') ??
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
      'unknown';
    const raw = clientId ? `cid:${clientId}` : `ip:${ip}`;
    return (await hashTokenWeb(raw)).slice(0, 16);
  }

  private today(): string {
    return new Date().toISOString().slice(0, 10);
  }

  checkAndConsume(key: string): {
    allowed: boolean;
    reason?: 'RATE_LIMIT' | 'DAILY_QUOTA';
    retryAfterSec?: number;
    quota: QuotaSnapshot;
  } {
    const now = Date.now();
    const day = this.today();

    let win = this.windows.get(key);
    if (!win || now >= win.resetAt) {
      win = { count: 0, resetAt: now + this.windowMs };
      this.windows.set(key, win);
    }

    let dailyEntry = this.daily.get(key);
    if (!dailyEntry || dailyEntry.day !== day) {
      dailyEntry = { day, count: 0 };
      this.daily.set(key, dailyEntry);
    }

    if (win.count >= this.maxPerWindow) {
      return {
        allowed: false,
        reason: 'RATE_LIMIT',
        retryAfterSec: Math.max(1, Math.ceil((win.resetAt - now) / 1000)),
        quota: {
          dailyUsed: dailyEntry.count,
          dailyLimit: this.dailyQuota,
          remaining: Math.max(0, this.dailyQuota - dailyEntry.count),
        },
      };
    }

    if (dailyEntry.count >= this.dailyQuota) {
      return {
        allowed: false,
        reason: 'DAILY_QUOTA',
        quota: {
          dailyUsed: dailyEntry.count,
          dailyLimit: this.dailyQuota,
          remaining: 0,
        },
      };
    }

    win.count += 1;
    dailyEntry.count += 1;

    return {
      allowed: true,
      quota: {
        dailyUsed: dailyEntry.count,
        dailyLimit: this.dailyQuota,
        remaining: Math.max(0, this.dailyQuota - dailyEntry.count),
      },
    };
  }

  getQuota(key: string): QuotaSnapshot {
    const day = this.today();
    const dailyEntry = this.daily.get(key);
    const used = dailyEntry && dailyEntry.day === day ? dailyEntry.count : 0;
    return {
      dailyUsed: used,
      dailyLimit: this.dailyQuota,
      remaining: Math.max(0, this.dailyQuota - used),
    };
  }

  prune(): void {
    const now = Date.now();
    const day = this.today();
    for (const [k, v] of this.windows) {
      if (now >= v.resetAt) this.windows.delete(k);
    }
    for (const [k, v] of this.daily) {
      if (v.day !== day) this.daily.delete(k);
    }
  }
}
