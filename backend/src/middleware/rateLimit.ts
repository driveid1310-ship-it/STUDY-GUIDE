import crypto from 'node:crypto';
import type { Request } from 'express';

interface WindowBucket {
  count: number;
  resetAt: number;
}

interface DailyBucket {
  day: string;
  count: number;
}

export interface QuotaSnapshot {
  dailyUsed: number;
  dailyLimit: number;
  remaining: number;
}

/**
 * In-memory non-content rate limiter and daily quota tracker.
 * Stores ONLY hashed client identifiers and integer counters — never question text.
 */
export class UsageLimiter {
  private readonly windows = new Map<string, WindowBucket>();
  private readonly daily = new Map<string, DailyBucket>();

  constructor(
    private readonly windowMs: number,
    private readonly maxPerWindow: number,
    private readonly dailyQuota: number
  ) {}

  getClientKey(req: Request): string {
    const clientIdHeader = req.headers['x-client-id'];
    const clientId =
      typeof clientIdHeader === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(clientIdHeader)
        ? clientIdHeader
        : '';
    const ip = req.ip ?? req.socket.remoteAddress ?? 'unknown';
    const raw = clientId ? `cid:${clientId}` : `ip:${ip}`;
    return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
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

    // Per-window burst check
    let win = this.windows.get(key);
    if (!win || now >= win.resetAt) {
      win = { count: 0, resetAt: now + this.windowMs };
      this.windows.set(key, win);
    }

    // Daily quota check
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

  /** Periodic cleanup to avoid unbounded memory growth. */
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
