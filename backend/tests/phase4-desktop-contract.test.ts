import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopRoot = path.resolve(__dirname, '../../desktop');

describe('OCRYX Phase 4 — Desktop Security & Packaging Contract', () => {
  it('configures valid Windows NSIS packaging metadata and ocryx:// protocol', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(desktopRoot, 'package.json'), 'utf8'));
    expect(pkg.main).toBe('dist-electron/main.js');
    expect(pkg.build.appId).toBe('app.ocryx.ghostmode');
    expect(pkg.build.productName).toBe('OCRYX Ghost Mode');
    expect(pkg.build.protocols[0].schemes).toEqual(['ocryx']);
    expect(pkg.build.win.icon).toBe('assets/icon.ico');
    expect(pkg.build.win.target[0]).toEqual({ target: 'nsis', arch: ['x64'] });
    expect(fs.existsSync(path.join(desktopRoot, 'assets/icon.ico'))).toBe(true);
    expect(fs.existsSync(path.join(desktopRoot, 'assets/icon.png'))).toBe(true);
    expect(fs.existsSync(path.join(desktopRoot, 'assets/tray.png'))).toBe(true);
  });

  it('enforces Electron security invariants, DPAPI safeStorage, and navigation guards', () => {
    const mainSrc = fs.readFileSync(path.join(desktopRoot, 'electron/main.ts'), 'utf8');
    expect(mainSrc).toContain('contextIsolation: true');
    expect(mainSrc).toContain('nodeIntegration: false');
    expect(mainSrc).toContain('sandbox: true');
    expect(mainSrc).toContain('safeStorage.encryptString');
    expect(mainSrc).toContain('safeStorage.decryptString');
    expect(mainSrc).toContain('setWindowOpenHandler');
    expect(mainSrc).toContain("on('will-navigate'");
    expect(mainSrc).toContain("Number.isFinite(patch.opacity)");
    expect(mainSrc).toContain('CommandOrControl+Shift+G');
    expect(mainSrc).toContain('CommandOrControl+Shift+F');
    expect(mainSrc).toContain('requestSingleInstanceLock');
  });

  it('enforces strict renderer CSP without unsafe-eval', () => {
    const html = fs.readFileSync(path.join(desktopRoot, 'index.html'), 'utf8');
    expect(html).toContain('Content-Security-Policy');
    expect(html).toContain("default-src 'self'");
    expect(html).not.toContain('unsafe-eval');
  });

  it('ensures desktop preload exposes only minimal typed IPC bridge (no fs/shell/node)', () => {
    const preloadSrc = fs.readFileSync(path.join(desktopRoot, 'electron/preload.ts'), 'utf8');
    expect(preloadSrc).toContain("contextBridge.exposeInMainWorld('ocryxGhost', api)");
    expect(preloadSrc).not.toContain('node:fs');
    expect(preloadSrc).not.toContain('child_process');
    expect(preloadSrc).not.toContain("require(");
  });

  it('desktop API client reuses shared backend endpoints without local API-key storage', () => {
    const apiSrc = fs.readFileSync(path.join(desktopRoot, 'src/lib/api.ts'), 'utf8');
    expect(apiSrc).toContain('/api/auth/me');
    expect(apiSrc).toContain('/api/settings');
    expect(apiSrc).toContain('/api/auth/logout');
    expect(apiSrc).toContain('/api/solve');
    expect(apiSrc).not.toContain('X-Provider-Api-Key');
    expect(apiSrc).not.toContain('localStorage');
  });
});
