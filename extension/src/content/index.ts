import { FloatingAssistant } from './assistant';

declare global {
  interface Window {
    __studyGuideInitialized?: boolean;
  }
}

if (!window.__studyGuideInitialized) {
  window.__studyGuideInitialized = true;
  const assistant = new FloatingAssistant();

  chrome.runtime.onMessage.addListener((message: { type?: string; prefillText?: string }) => {
    switch (message?.type) {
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
  });
}
