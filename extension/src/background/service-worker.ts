import { checkBackendHealth, solveQuestion } from '../shared/api';
import { SessionStateManager } from '../shared/session';
import { loadPreferences, savePreferences } from '../shared/storage';
import type { ExtensionMessage, SessionState, StudyGuidePreferences } from '../shared/types';

function redactForContentScript(prefs: StudyGuidePreferences): StudyGuidePreferences {
  return {
    ...prefs,
    byokKey: '',
    authToken: '',
    savedAccounts: [],
  };
}

let activeSolveController: AbortController | null = null;

const CONTEXT_MENU_ID = 'ocryx-ask-selection';

function cancelPendingSolve(): void {
  if (activeSolveController) {
    activeSolveController.abort();
    activeSolveController = null;
  }
}

function updateActionBadge(enabled: boolean): void {
  if (!chrome.action?.setBadgeText) return;
  if (enabled) {
    chrome.action.setBadgeText({ text: '' }).catch(() => {});
  } else {
    chrome.action.setBadgeBackgroundColor({ color: '#4D252B' }).catch(() => {});
    chrome.action.setBadgeText({ text: 'OFF' }).catch(() => {});
  }
}

async function broadcastSessionState(state: SessionState): Promise<void> {
  updateActionBadge(state.enabled);

  // Notify open popup / options pages
  chrome.runtime.sendMessage({ type: 'SESSION_STATE_CHANGED', state }).catch(() => {
    // Popup or options page may not be open
  });

  // Notify all active web tabs
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (tab.id !== undefined && tab.url && /^https?:\/\//.test(tab.url)) {
        chrome.tabs.sendMessage(tab.id, { type: 'SESSION_STATE_CHANGED', state }).catch(() => {
          // Tab may not have content script loaded yet
        });
      }
    }
  } catch {
    // Ignore tab query errors
  }
}

async function sendToCurrentTab(message: { type: string; prefillText?: string }): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id !== undefined) {
    chrome.tabs.sendMessage(tab.id, message).catch(() => {
      // Restricted page (chrome://, Chrome Web Store, etc.)
    });
  }
}

const sessionManager = new SessionStateManager({
  async loadEnabled() {
    const prefs = await loadPreferences();
    return prefs.enabled;
  },
  async persistEnabled(enabled: boolean) {
    await savePreferences({ enabled });
  },
  onDeactivate() {
    cancelPendingSolve();
  },
  onStateChange(state: SessionState) {
    void broadcastSessionState(state);
  },
});

// Keep badge synced after service worker wake-up / restart
sessionManager.hydrate().then((state) => updateActionBadge(state.enabled)).catch(() => {});

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: 'Ask OCRYX',
      contexts: ['selection'],
    });
  });
  sessionManager.hydrate().then((state) => updateActionBadge(state.enabled)).catch(() => {});
});

chrome.runtime.onStartup?.addListener(() => {
  sessionManager.hydrate().then((state) => updateActionBadge(state.enabled)).catch(() => {});
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== CONTEXT_MENU_ID || !tab?.id) return;
  const state = await sessionManager.hydrate();
  if (!state.enabled) {
    await sessionManager.setEnabled(true);
  }
  const selectedText = typeof info.selectionText === 'string' ? info.selectionText.trim() : '';
  chrome.tabs.sendMessage(tab.id, { type: 'OPEN_ASSISTANT', prefillText: selectedText }).catch(() => {
    // Ignore if tab cannot receive messages
  });
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'toggle-ocryx') {
    await sessionManager.toggle();
  }
});

chrome.runtime.onMessage.addListener((message: ExtensionMessage, sender, sendResponse) => {
  if (chrome.runtime?.id && sender.id && sender.id !== chrome.runtime.id) {
    return false;
  }
  const fromContentScript = Boolean(sender.tab);

  (async () => {
    try {
      switch (message.type) {
        case 'GET_SESSION_STATE': {
          const state = await sessionManager.hydrate();
          sendResponse({ ok: true, state });
          return;
        }

        case 'SET_ENABLED': {
          const state = await sessionManager.setEnabled(message.enabled);
          sendResponse({ ok: true, state });
          return;
        }

        case 'TOGGLE_ENABLED': {
          const outcome = await sessionManager.toggle();
          sendResponse({ ok: true, ...outcome });
          return;
        }

        case 'GET_PREFERENCES': {
          const prefs = await loadPreferences();
          const state = await sessionManager.hydrate();
          sendResponse({
            ok: true,
            preferences: fromContentScript ? redactForContentScript(prefs) : prefs,
            state,
          });
          return;
        }

        case 'SAVE_PREFERENCES': {
          const prefs = await savePreferences(message.patch);
          if (typeof message.patch.enabled === 'boolean') {
            await sessionManager.setEnabled(message.patch.enabled);
          }
          sendResponse({
            ok: true,
            preferences: fromContentScript ? redactForContentScript(prefs) : prefs,
            state: sessionManager.getState(),
          });
          return;
        }

        case 'CHECK_HEALTH': {
          const prefs = await loadPreferences();
          const health = await checkBackendHealth(prefs.backendUrl);
          sendResponse({ ok: true, health });
          return;
        }

        case 'CANCEL_PENDING': {
          cancelPendingSolve();
          sendResponse({ ok: true });
          return;
        }

        case 'EMERGENCY_CLOSE': {
          const state = await sessionManager.setEnabled(false);
          sendResponse({ ok: true, state });
          return;
        }

        case 'REACTIVATE_SESSION': {
          const state = await sessionManager.setEnabled(true);
          const prefs = await loadPreferences();
          sendResponse({
            ok: true,
            preferences: fromContentScript ? redactForContentScript(prefs) : prefs,
            state,
          });
          return;
        }

        case 'SOLVE_REQUEST': {
          const currentState = await sessionManager.hydrate();
          if (!currentState.enabled) {
            sendResponse({
              ok: false,
              error: {
                code: 'SESSION_DISABLED',
                message: 'OCRYX is currently OFF. Press Ctrl+Shift+A or toggle ON to start a fresh session.',
              },
            });
            return;
          }

          const prefs = await loadPreferences();
          const requestVersion = currentState.sessionVersion;

          // Cancel any superseded request so stale answers never linger
          cancelPendingSolve();
          const controller = new AbortController();
          activeSolveController = controller;

          try {
            const result = await solveQuestion(prefs, message.payload, controller.signal);

            // Discard late response if session was disabled or restarted while awaiting
            if (!sessionManager.isRequestCurrent(requestVersion)) {
              sendResponse({
                ok: false,
                error: {
                  code: 'SESSION_CANCELLED',
                  message: 'Session was reset while waiting for a response. Answer discarded.',
                },
              });
              return;
            }

            sendResponse({ ok: true, result, sessionVersion: requestVersion });
          } catch (err) {
            if (!sessionManager.isRequestCurrent(requestVersion)) {
              sendResponse({
                ok: false,
                error: {
                  code: 'SESSION_CANCELLED',
                  message: 'Request cancelled because OCRYX was turned OFF.',
                },
              });
              return;
            }
            const e = err as { code?: string; message?: string };
            sendResponse({
              ok: false,
              error: {
                code: e.code ?? 'SOLVE_ERROR',
                message: e.message ?? 'Failed to process request.',
              },
            });
          } finally {
            if (activeSolveController === controller) {
              activeSolveController = null;
            }
          }
          return;
        }

        case 'TOGGLE_ASSISTANT':
        case 'OPEN_ASSISTANT': {
          const state = await sessionManager.hydrate();
          if (!state.enabled) {
            sendResponse({ ok: false, error: { code: 'SESSION_DISABLED', message: 'OCRYX is OFF.' } });
            return;
          }
          await sendToCurrentTab(message);
          sendResponse({ ok: true });
          return;
        }

        case 'SESSION_STATE_CHANGED': {
          sendResponse({ ok: true });
          return;
        }
      }
    } catch (err) {
      const e = err as { message?: string };
      sendResponse({
        ok: false,
        error: { code: 'INTERNAL_ERROR', message: e.message ?? 'Unexpected extension error.' },
      });
    }
  })();

  return true; // keep message channel open for async response
});
