/**
 * Read-only production smoke test script for OCRYX (Vercel + Render + Neon PostgreSQL).
 *
 * Classification: READ-ONLY HTTP CHECK (no secrets sent, no mutations performed).
 *
 * Usage:
 *   node backend/scripts/smoke-test-production.mjs --api https://<render-service>.onrender.com [--web https://<vercel-project>.vercel.app]
 */

function getArg(flag) {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1].trim().replace(/\/+$/, '') : '';
}

const apiUrl = getArg('--api');
const webUrl = getArg('--web');

if (!apiUrl || !/^https?:\/\//.test(apiUrl)) {
  console.error('Usage: node backend/scripts/smoke-test-production.mjs --api https://<render-api> [--web https://<vercel-web>]');
  process.exit(1);
}

const results = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? '[PASS]' : '[FAIL]'} ${name}: ${detail}`);
}

async function run() {
  // 1. /api/health
  const healthRes = await fetch(`${apiUrl}/api/health`, {
    headers: webUrl ? { Origin: webUrl } : {},
  });
  const healthBody = await healthRes.json().catch(() => ({}));
  record(
    'GET /api/health',
    healthRes.status === 200 &&
      healthBody.status === 'ok' &&
      healthBody.historyStored === false &&
      healthBody.databaseOk !== false,
    `HTTP ${healthRes.status}, status=${healthBody.status}, db=${healthBody.database ?? 'unknown'}, dbOk=${healthBody.databaseOk ?? 'n/a'}, historyStored=${healthBody.historyStored}`
  );

  // 2. Security & cache headers
  const nosniff = healthRes.headers.get('x-content-type-options') === 'nosniff';
  const noStore = (healthRes.headers.get('cache-control') ?? '').includes('no-store');
  record(
    'API security & cache headers',
    nosniff && noStore,
    `nosniff=${nosniff}, no-store=${noStore}`
  );

  // 3. CORS header when --web origin is provided
  if (webUrl) {
    const allowedOrigin = healthRes.headers.get('access-control-allow-origin');
    record(
      'CORS allow-origin',
      allowedOrigin === webUrl,
      `expected=${webUrl}, actual=${allowedOrigin ?? 'missing'}`
    );
  }

  // 4. /api/providers
  const provRes = await fetch(`${apiUrl}/api/providers`);
  const provBody = await provRes.json().catch(() => ({}));
  const provIds = Array.isArray(provBody.providers) ? provBody.providers.map((p) => p.id) : [];
  record(
    'GET /api/providers',
    provRes.status === 200 && provIds.includes('gemini') && provIds.includes('openai') && provIds.includes('anthropic'),
    `HTTP ${provRes.status}, providers=[${provIds.join(', ')}]`
  );

  // 5. /api/auth/config (never prints secrets)
  const authRes = await fetch(`${apiUrl}/api/auth/config`);
  const authBody = await authRes.json().catch(() => ({}));
  record(
    'GET /api/auth/config',
    authRes.status === 200,
    `HTTP ${authRes.status}, googleConfigured=${Boolean(authBody.googleConfigured)}, googleOAuthConfigured=${Boolean(authBody.googleOAuthConfigured)}`
  );

  // 6. Optional frontend check
  if (webUrl) {
    const webRes = await fetch(webUrl);
    const html = await webRes.text();
    const hasOcryx = html.includes('OCRYX');
    const webNosniff = webRes.headers.get('x-content-type-options') === 'nosniff';
    record(
      'GET frontend /',
      webRes.status === 200 && hasOcryx,
      `HTTP ${webRes.status}, containsOCRYX=${hasOcryx}, nosniff=${webNosniff}`
    );
  }

  const failed = results.filter((r) => !r.ok).length;
  console.log(`\nSummary: ${results.length - failed} pass, ${failed} fail`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(`[FAIL] Smoke test error: ${err instanceof Error ? err.message : 'UnknownError'}`);
  process.exit(1);
});
