/**
 * Safe online backup utility for OCRYX SQLite database (Node 22 built-in `node:sqlite`).
 *
 * Uses `VACUUM INTO` so backups are consistent even while the backend is serving traffic in WAL mode.
 * Usage:
 *   node backend/scripts/backup-db.mjs [sourceDbPath] [outputBackupPath]
 *
 * Example (Render Persistent Disk):
 *   node backend/scripts/backup-db.mjs /var/data/ocryx.sqlite /var/data/backups/ocryx-$(date +%F).sqlite
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const sourcePath = process.argv[2] ?? process.env.DATABASE_PATH ?? './data/ocryx.sqlite';
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const destPath =
  process.argv[3] ?? path.join(path.dirname(sourcePath), 'backups', `ocryx-${timestamp}.sqlite`);

if (!fs.existsSync(sourcePath)) {
  console.error(`Source database not found: ${sourcePath}`);
  process.exit(1);
}

fs.mkdirSync(path.dirname(destPath), { recursive: true });
const escapedDest = destPath.replace(/'/g, "''");

const db = new DatabaseSync(sourcePath, { readOnly: true });
try {
  db.exec(`VACUUM INTO '${escapedDest}';`);
  const stats = fs.statSync(destPath);
  console.log(`Backup created: ${destPath} (${stats.size} bytes)`);
} finally {
  db.close();
}
