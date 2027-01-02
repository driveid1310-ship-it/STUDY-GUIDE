import { contextBridge, ipcRenderer } from 'electron';
import type { GhostSettings } from './main';

export interface GhostStatePayload {
  settings: GhostSettings;
  shortcutWarnings: string[];
  hasToken: boolean;
  encryptionAvailable: boolean;
}

const api = {
  getState: (): Promise<GhostStatePayload> => ipcRenderer.invoke('ghost:get-state'),
  updateSettings: (
    partial: Partial<GhostSettings>
  ): Promise<{ settings: GhostSettings; shortcutWarnings: string[] }> =>
    ipcRenderer.invoke('ghost:update-settings', partial),
  hide: (): Promise<void> => ipcRenderer.invoke('ghost:hide'),
  minimize: (): Promise<void> => ipcRenderer.invoke('ghost:minimize'),
  quit: (): Promise<void> => ipcRenderer.invoke('ghost:quit'),
  getToken: (): Promise<string | null> => ipcRenderer.invoke('ghost:get-token'),
  setToken: (token: string | null): Promise<boolean> => ipcRenderer.invoke('ghost:set-token', token),
  openExternal: (url: string): Promise<boolean> => ipcRenderer.invoke('ghost:open-external', url),
  onFocusInput: (cb: () => void): (() => void) => {
    const listener = () => cb();
    ipcRenderer.on('ghost:focus-input', listener);
    return () => ipcRenderer.removeListener('ghost:focus-input', listener);
  },
};

contextBridge.exposeInMainWorld('ocryxGhost', api);
