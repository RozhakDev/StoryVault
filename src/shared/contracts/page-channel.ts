import { CHANNEL_TOKENS, TIMINGS } from '../config/constants';
import type { StoryVaultSettings } from '../storage/settings';

export const HANDSHAKE = CHANNEL_TOKENS.handshake;
export const RETRY = CHANNEL_TOKENS.retry;

export interface PageSettings {
  anonStories: boolean;
}

export const NO_PAGE_SETTINGS: PageSettings = {
  anonStories: false,
};

export function toPageSettings(s: StoryVaultSettings): PageSettings {
  return { anonStories: s['stories.anon'] };
}

export type HookKind = 'net';

export function hooksFor(p: PageSettings): HookKind[] {
  return p.anonStories ? ['net'] : [];
}

export type ToPageMessage =
  | { t: 'init' }
  | { t: 'settings'; s: PageSettings }
  | { t: 'rpc'; id: number; op: string; args: Record<string, unknown> };

export type FromPageMessage =
  | { t: 'rpc-reply'; id: number; ok: true; result: unknown }
  | { t: 'rpc-reply'; id: number; ok: false; error: string }
  | { t: 'asbd'; value: string }
  | { t: 'seen-blocked' };

type Win = Pick<Window, 'addEventListener' | 'removeEventListener' | 'postMessage'>;

export function offerPort(win: Win, onConnect: (port: MessagePort) => void): void {
  let connected = false;
  const offer = () => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = (e: MessageEvent) => {
      if (connected || e.data?.t !== 'init') return;
      connected = true;
      win.removeEventListener('message', onRetry, true);
      onConnect(port1);
    };
    win.postMessage(HANDSHAKE, '*', [port2]);
  };
  const onRetry = (e: MessageEvent) => {
    if (e.data !== RETRY) return;
    e.stopImmediatePropagation();
    if (!connected) offer();
  };
  win.addEventListener('message', onRetry, true);
  offer();
}

export function acceptPort(win: Win, onPort: (port: MessagePort) => void, retryMs: number = TIMINGS.portRetryMs): void {
  const onMessage = (e: MessageEvent) => {
    if (e.data !== HANDSHAKE || e.source !== win || !e.ports?.[0]) return;
    e.stopImmediatePropagation();
    win.removeEventListener('message', onMessage, true);
    clearTimeout(timer);
    onPort(e.ports[0]);
  };
  win.addEventListener('message', onMessage, true);
  const timer = setTimeout(() => win.postMessage(RETRY, '*'), retryMs);
}
