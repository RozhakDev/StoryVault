import { TIMINGS } from '@shared/config/constants';
import { acceptPort, toPageSettings, type FromPageMessage, type ToPageMessage } from '@shared/contracts/page-channel';
import type { StoryVaultSettings } from '@shared/storage/settings';

let port: MessagePort | undefined;
const outbox: ToPageMessage[] = [];
let seq = 0;

const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: number }>();
const pageListeners = new Map<FromPageMessage['t'], Set<(m: FromPageMessage) => void>>();

function post(m: ToPageMessage): void {
  if (port) {
    try {
      port.postMessage(m);
    } catch {
      port = undefined;
    }
  } else {
    outbox.push(m);
  }
}

function onMessage(m: FromPageMessage): void {
  if (m?.t === 'rpc-reply') {
    const p = pending.get(m.id);
    if (!p) return;
    pending.delete(m.id);
    clearTimeout(p.timer);
    if (m.ok) p.resolve(m.result);
    else p.reject(new Error(m.error));
    return;
  }
  pageListeners.get(m?.t)?.forEach((l) => {
    try {
      l(m);
    } catch {
    }
  });
}

export function connectPage(): void {
  acceptPort(window, (p) => {
    port = p;
    p.onmessage = (e) => onMessage(e.data as FromPageMessage);
    try {
      p.postMessage({ t: 'init' } satisfies ToPageMessage);
      for (const m of outbox.splice(0)) p.postMessage(m);
    } catch {
      port = undefined;
    }
  });
}

let lastSettings = '';
export function sendPageSettings(s: StoryVaultSettings): void {
  const ps = toPageSettings(s);
  const key = JSON.stringify(ps);
  if (key === lastSettings) return;
  lastSettings = key;
  post({ t: 'settings', s: ps });
}

export function onPage<T extends FromPageMessage['t']>(
  type: T,
  fn: (m: Extract<FromPageMessage, { t: T }>) => void,
): () => void {
  let set = pageListeners.get(type);
  if (!set) pageListeners.set(type, (set = new Set()));
  const wrapped = (m: FromPageMessage) => fn(m as Extract<FromPageMessage, { t: T }>);
  set.add(wrapped);
  return () => set.delete(wrapped);
}

export function bridge<T>(
  op: string,
  args: Record<string, unknown> = {},
  timeoutMs: number = TIMINGS.bridgeTimeoutMs,
): Promise<T> {
  const id = ++seq;
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      pending.delete(id);
      reject(new Error('StoryVault page bridge timed out — reload Instagram.'));
    }, timeoutMs);
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject, timer });
    post({ t: 'rpc', id, op, args });
  });
}

export function bridgeSafe<T>(op: string, args: Record<string, unknown>, fallback: T): Promise<T> {
  return bridge<T>(op, args, TIMINGS.bridgeSafeTimeoutMs).catch(() => fallback);
}
