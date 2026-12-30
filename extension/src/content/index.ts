import type { SessionState } from '../shared/types';
import { FloatingAssistant } from './assistant';

declare global {
  interface Window {
    __studyGuideInitialized?: boolean;
  }
}

if (!window.__studyGuideInitialized) {
  window.__studyGuideInitialized = true;
  const assistant = new FloatingAssistant();

  chrome.runtime.onMessage.addListener(
    (message: { type?: string; prefillText?: string; state?: SessionState }) => {
      switch (message?.type) {
        case 'SESSION_STATE_CHANGED':
          if (message.state) assistant.applySessionState(message.state);
          break;
        case 'TOGGLE_ASSISTANT':
          assistant.toggle();
          break;
        case 'OPEN_ASSISTANT':
          assistant.open(message.prefillText);
          break;
        case 'EMERGENCY_CLOSE':
          assistant.triggerEmergencyClose();
          break;
      }
    }
  );
}
