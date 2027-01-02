/**
 * Read-only local production-readiness & secret-hygiene validator for OCRYX (Phase 7).
 *
 * Classification: LOCAL-ONLY / READ-ONLY.
 * - Never creates Cloudflare resources.
 * - Never runs remote migrations or deploys.
 * - Never prints matched secret values.
 *
 * Usage:
 *   node backend/scripts/check-production-readiness.mjs [--json]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultRepoRoot = path.resolve(__dirname, '../..');

const SECRET_PATTERNS = [
  { name: 'Google API key', regex: /\bAIzaSy[A-Za-z0-9_-]{20,}\b/ },
  { name: 'OpenAI project key', regex: /\bsk-proj-[A-Za-z0-9_-]{20,}\b/ },
  { name: 'Anthropic API key', regex: /\bsk-ant-api[A-Za-z0-9_-]{20,}\b/ },
  { name: 'Google OAuth client secret', regex: /\bGOCSPX-[A-Za-z0-9_-]{16,}\b/ },
  { name: 'PEM private key block', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
];

const SCAN_DIRS = [
  'backend/src',
  'website/src',
  'extension/src',
  'desktop/src',
  'desktop/electron',
];

const SCAN_FILES = [
  'backend/wrangler.toml',
  '.env.example',
  'website/.env.example',
  'render.yaml',
  'website/vercel.json',
  'website/public/_headers',
  'website/public/_redirects',
];

function walkFiles(dirPath) {
  if (!fs.existsSync(dirPath)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'dist-electron') {
      continue;
    }
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (/\.(ts|tsx|js|mjs|cjs|json|toml|yaml|yml|css|html)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

export function runProductionReadinessCheck(repoRoot = defaultRepoRoot) {
  const checks = [];
  const add = (id, status, category, message) => {
    checks.push({ id, status, category, message });
  };

  // 1. Wrangler configuration check
  const wranglerPath = path.join(repoRoot, 'backend/wrangler.toml');
  if (!fs.existsSync(wranglerPath)) {
    add('wrangler-exists', 'fail', 'workers', 'Missing backend/wrangler.toml.');
  } else {
    const wrangler = fs.readFileSync(wranglerPath, 'utf8');
    const hasMain = /main\s*=\s*"src\/worker\.ts"/.test(wrangler);
    const hasCompat = /compatibility_date\s*=\s*"\d{4}-\d{2}-\d{2}"/.test(wrangler);
    const hasDbBinding = /binding\s*=\s*"DB"/.test(wrangler);
    const hasMigrationsDir = /migrations_dir\s*=\s*"migrations"/.test(wrangler);
    const hasCron = /crons\s*=\s*\[/.test(wrangler);

    add(
      'wrangler-core',
      hasMain && hasCompat && hasDbBinding && hasMigrationsDir && hasCron ? 'pass' : 'fail',
      'workers',
      'wrangler.toml configures main, compatibility_date, D1 binding DB, migrations_dir, and cron trigger.'
    );

    if (wrangler.includes('REPLACE_WITH_D1_DATABASE_ID')) {
      add(
        'd1-database-id',
        'pending',
        'd1',
        'D1 database_id is still placeholder REPLACE_WITH_D1_DATABASE_ID (pending approved `wrangler d1 create`).'
      );
    } else {
      add('d1-database-id', 'pass', 'd1', 'D1 database_id is populated.');
    }

    const activeOriginsSet =
      /^FRONTEND_URL\s*=/m.test(wrangler) &&
      /^CORS_ORIGINS\s*=/m.test(wrangler) &&
      /^GOOGLE_REDIRECT_URI\s*=/m.test(wrangler);
    add(
      'wrangler-origins',
      activeOriginsSet ? 'pass' : 'pending',
      'routing',
      activeOriginsSet
        ? 'Production FRONTEND_URL, CORS_ORIGINS, and GOOGLE_REDIRECT_URI are configured.'
        : 'Production FRONTEND_URL, CORS_ORIGINS, and GOOGLE_REDIRECT_URI are commented placeholders (pending approved URLs).'
    );
  }

  // 2. D1 initial migration check (zero-history invariant)
  const migrationPath = path.join(repoRoot, 'backend/migrations/0001_initial.sql');
  if (!fs.existsSync(migrationPath)) {
    add('d1-migration', 'fail', 'd1', 'Missing backend/migrations/0001_initial.sql.');
  } else {
    const sql = fs.readFileSync(migrationPath, 'utf8');
    const createdTables = [...sql.matchAll(/CREATE TABLE IF NOT EXISTS\s+([a-z_]+)/gi)].map((m) =>
      m[1].toLowerCase()
    );
    const expectedTables = ['users', 'sessions', 'user_api_keys'];
    const tablesMatch =
      createdTables.length === expectedTables.length &&
      expectedTables.every((t) => createdTables.includes(t));
    const hasCascade = (sql.match(/ON DELETE CASCADE/gi) ?? []).length >= 2;
    const hasIndexes =
      sql.includes('idx_sessions_user_id') && sql.includes('idx_sessions_expires_at');

    add(
      'd1-schema-zero-history',
      tablesMatch && hasCascade && hasIndexes ? 'pass' : 'fail',
      'd1',
      `0001_initial.sql defines exact zero-history tables (${createdTables.join(', ')}), cascades, and indexes.`
    );
  }

  // 3. Cloudflare Pages config check
  const redirectsPath = path.join(repoRoot, 'website/public/_redirects');
  const headersPath = path.join(repoRoot, 'website/public/_headers');
  const redirectsOk =
    fs.existsSync(redirectsPath) &&
    /\/\*\s+\/index\.html\s+200/.test(fs.readFileSync(redirectsPath, 'utf8'));
  const headersText = fs.existsSync(headersPath) ? fs.readFileSync(headersPath, 'utf8') : '';
  const headersOk =
    headersText.includes('X-Content-Type-Options: nosniff') &&
    headersText.includes('X-Frame-Options: DENY') &&
    headersText.includes('Referrer-Policy:');
  add(
    'pages-config',
    redirectsOk && headersOk ? 'pass' : 'fail',
    'pages',
    'Cloudflare Pages _redirects SPA fallback and _headers security rules are valid.'
  );

  // 4. Legacy rollback preservation check
  const legacyOk =
    fs.existsSync(path.join(repoRoot, 'render.yaml')) &&
    fs.existsSync(path.join(repoRoot, 'website/vercel.json')) &&
    fs.existsSync(path.join(repoRoot, 'backend/src/db.ts'));
  add(
    'legacy-rollback',
    legacyOk ? 'pass' : 'fail',
    'rollback',
    'Legacy Render, Vercel, and Node SQLite configurations are preserved for rollback.'
  );

  // 5. Chrome Extension MV3 & Desktop contract spot check
  const manifestPath = path.join(repoRoot, 'extension/public/manifest.json');
  const manifestOk =
    fs.existsSync(manifestPath) &&
    JSON.parse(fs.readFileSync(manifestPath, 'utf8')).manifest_version === 3;
  add(
    'extension-mv3',
    manifestOk ? 'pass' : 'fail',
    'extension',
    'Chrome Extension manifest_version is 3.'
  );

  const desktopPkgPath = path.join(repoRoot, 'desktop/package.json');
  const desktopPkg = fs.existsSync(desktopPkgPath)
    ? JSON.parse(fs.readFileSync(desktopPkgPath, 'utf8'))
    : null;
  const desktopOk = Boolean(
    desktopPkg?.build?.protocols?.[0]?.schemes?.includes('ocryx') &&
      desktopPkg?.build?.appId === 'app.ocryx.ghostmode'
  );
  add(
    'desktop-contract',
    desktopOk ? 'pass' : 'fail',
    'desktop',
    'Ghost Mode desktop configures ocryx:// protocol and appId app.ocryx.ghostmode.'
  );

  // 6. Secret hygiene scan (never prints matched values)
  const filesToScan = [
    ...SCAN_FILES.map((rel) => path.join(repoRoot, rel)).filter((p) => fs.existsSync(p)),
    ...SCAN_DIRS.flatMap((rel) => walkFiles(path.join(repoRoot, rel))),
  ];
  const findings = [];
  for (const file of filesToScan) {
    const content = fs.readFileSync(file, 'utf8');
    for (const pattern of SECRET_PATTERNS) {
      if (pattern.regex.test(content)) {
        findings.push(`${path.relative(repoRoot, file)} (${pattern.name})`);
      }
    }
  }
  add(
    'secret-scan',
    findings.length === 0 ? 'pass' : 'fail',
    'security',
    findings.length === 0
      ? `Scanned ${filesToScan.length} source/config files — 0 leaked secret patterns found.`
      : `Potential secret pattern detected in: ${findings.join(', ')}`
  );

  const summary = {
    pass: checks.filter((c) => c.status === 'pass').length,
    pending: checks.filter((c) => c.status === 'pending').length,
    fail: checks.filter((c) => c.status === 'fail').length,
  };

  return { ok: summary.fail === 0, summary, checks };
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath && invokedPath.endsWith('check-production-readiness.mjs')) {
  const report = runProductionReadinessCheck();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log('OCRYX Phase 7 — Production Readiness Check (READ-ONLY)');
    for (const c of report.checks) {
      const tag = c.status === 'pass' ? '[PASS]' : c.status === 'pending' ? '[PENDING]' : '[FAIL]';
      console.log(`${tag} (${c.category}) ${c.message}`);
    }
    console.log(
      `Summary: ${report.summary.pass} pass, ${report.summary.pending} pending provisioning, ${report.summary.fail} fail`
    );
  }
  if (!report.ok) {
    process.exit(1);
  }
}
