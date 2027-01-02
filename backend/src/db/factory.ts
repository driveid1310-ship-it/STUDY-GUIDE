import type { AppConfig } from '../config.js';
import { OcryxDatabase } from '../db.js';
import { PostgresOcryxRepository } from './postgres.js';
import type { OcryxRepository } from './repository.js';
import { SqliteOcryxRepository } from './sqlite.js';

/**
 * Environment-based repository selector:
 *   - Uses PostgreSQL (`DATABASE_URL`) when configured (Render + Neon Free production).
 *   - Falls back to local SQLite (`DATABASE_PATH`) for local development and tests.
 *
 * Preserves Cloudflare D1 (`D1OcryxRepository`) separately for Worker deployments.
 */
export function createRepository(config: AppConfig): OcryxRepository {
  if (config.databaseUrl && config.databaseUrl.trim().length > 0) {
    return new PostgresOcryxRepository(config.databaseUrl.trim());
  }
  return new SqliteOcryxRepository(new OcryxDatabase(config.databasePath));
}
