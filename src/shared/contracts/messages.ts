import type { DownloadTask } from './types';

export type ExtensionMessage =
  | { type: 'DOWNLOAD_MEDIA'; payload: { tasks: DownloadTask[] } }
  | { type: 'SEEN_BLOCKED' }
  | { type: 'GET_BLOCKED_COUNT' }
  | { type: 'RESET_BLOCKED_COUNT' };

export type TabMessage =
  | { type: 'GET_STORY_STATE' }
  | { type: 'SAVE_ACTIVE_STORY' }
  | { type: 'SAVE_ACTIVE_TRAY' };

export type DownloadResponse =
  | { ok: true; count: number }
  | { ok: false; error: string };

export interface BlockedCountResponse {
  count: number;
}

export interface StoryStateResponse {
  kind: 'stories' | 'highlight' | 'other';
  username?: string;
  trayCount: number;
  hasMedia: boolean;
}

export interface ActionResponse {
  ok: boolean;
  error?: string;
}

export function isExtensionContextValid(): boolean {
  return typeof chrome !== 'undefined' && typeof chrome.runtime?.sendMessage === 'function' && Boolean(chrome.runtime?.id);
}

export function sendBackgroundMessage<R = DownloadResponse>(message: ExtensionMessage): Promise<R> {
  if (typeof chrome === 'undefined' || typeof chrome.runtime?.sendMessage !== 'function') {
    return Promise.reject(new Error('Extension was reloaded — refresh Instagram (F5) and try again.'));
  }
  return chrome.runtime.sendMessage(message) as Promise<R>;
}

export function sendTabMessage<R>(tabId: number, message: TabMessage): Promise<R> {
  if (typeof chrome === 'undefined' || typeof chrome.tabs?.sendMessage !== 'function') {
    return Promise.reject(new Error('Cannot reach Instagram tab — refresh the page and try again.'));
  }
  return chrome.tabs.sendMessage(tabId, message) as Promise<R>;
}
