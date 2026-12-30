import { checkBackendHealth, solveQuestion } from '../shared/api';
import { loadPreferences, savePreferences } from '../shared/storage';
import type { ExtensionMessage } from '../shared/types';

let activeSolveController: AbortController | null = null;

const CONTEXT_MENU_ID = 'study-guide-ask-selection';

function cancelPendingSolve(): void {
  if (activeSolveController) {
    activeSolveController.abort();
    activeSolveController = null;
  }
}

async function broadcastToActiveTabs(message: { type: string; prefillText?: string }): Promise<void> {
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (tab.id !== undefined && tab.url && /^https?:\/\//.test(tab.url)) {
        chrome.tabs.sendMessage(tab.id, message).catch(() => {
          // Content script may not be loaded on restricted or pre-existing tabs
        });
      }
    }
  } catch {
    // Ignore tab broadcast failures
  }
}

async function sendToCurrentTab(message: { type: string; prefillText?: string }): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id !== undefined) {
    chrome.tabs.sendMessage(tab.id, message).catch(() => {
      // Tab may be chrome:// or un-injectable
    });
  }
}

async function performEmergencyClose(): Promise<void> {
  cancelPendingSolve();
  await savePreferences({ sessionActive: false });
  await broadcastToActiveTabs({ type: 'EMERGENCY_CLOSE' });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: 'Ask STUDY GUIDE',
      contexts: ['selection'],
    });
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== CONTEXT_MENU_ID || !tab?.id) return;
  const prefs = await loadPreferences();
  if (!prefs.sessionActive) {
    await savePreferences({ sessionActive: true });
  }
  const selectedText = typeof info.selectionText === 'string' ? info.selectionText.trim() : '';
  chrome.tabs.sendMessage(tab.id, { type: 'OPEN_ASSISTANT', prefillText: selectedText }).catch(() => {
    // Ignore if tab cannot receive messages
  });
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'emergency-close') {
    await performEmergencyClose();
    return;
  }
  if (command === 'toggle-assistant') {
    const prefs = await loadPreferences();
    if (!prefs.sessionActive) {
      // Respect deactivated state until explicitly reactivated
      return;
    }
    await sendToCurrentTab({ type: 'TOGGLE_ASSISTANT' });
  }
});

chrome.runtime.onMessage.addListener((message: ExtensionMessage, _sender, sendResponse) => {
  (async () => {
    try {
      switch (message.type) {
        case 'GET_PREFERENCES': {
          const prefs = await loadPreferences();
          sendResponse({ ok: true, preferences: prefs });
          return;
        }

        case 'SAVE_PREFERENCES': {
          const prefs = await savePreferences(message.patch);
          sendResponse({ ok: true, preferences: prefs });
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
          await performEmergencyClose();
          sendResponse({ ok: true });
          return;
        }

        case 'REACTIVATE_SESSION': {
          const prefs = await savePreferences({ sessionActive: true });
          sendResponse({ ok: true, preferences: prefs });
          return;
        }

        case 'SOLVE_REQUEST': {
          const prefs = await loadPreferences();
          if (!prefs.sessionActive) {
            sendResponse({
              ok: false,
              error: {
                code: 'SESSION_DISABLED',
                message: 'Session is paused after Emergency Close. Reactivate STUDY GUIDE to continue.',
              },
            });
            return;
          }

          // Cancel any superseded request so no stale answers linger
          cancelPendingSolve();
          const controller = new AbortController();
          activeSolveController = controller;

          try {
            const result = await solveQuestion(prefs, message.payload, controller.signal);
            sendResponse({ ok: true, result });
          } catch (err) {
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
          await sendToCurrentTab(message);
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
