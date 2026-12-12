import { LIMITS, TIMINGS } from '@shared/config/constants';
import type { RelaySource } from '@shared/instagram/relay';

interface RelayEnvironment {
  getStore?: () => { getSource: () => RelaySource };
}

interface FiberProps {
  environment?: RelayEnvironment;
  value?: { environment?: RelayEnvironment };
}

interface Fiber {
  memoizedProps?: FiberProps;
  return?: Fiber;
}

let fiberKey: string | undefined;
let relaySource: RelaySource | undefined;
let relayRetryAt = 0;

function fiberOf(el: Element): Fiber | undefined {
  if (!fiberKey) fiberKey = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
  return fiberKey ? (el as unknown as Record<string, Fiber>)[fiberKey] : undefined;
}

function sourceAbove(el: Element): RelaySource | undefined {
  let f = fiberOf(el);
  for (let i = 0; i < LIMITS.fiberMaxWalk && f; i++, f = f.return) {
    const env = f.memoizedProps?.environment ?? f.memoizedProps?.value?.environment;
    if (env && typeof env.getStore === 'function') return env.getStore().getSource();
  }
  return undefined;
}

function findRelaySource(): RelaySource | undefined {
  for (const sel of ['main div', 'div[role="main"] div']) {
    const el = document.querySelector(sel);
    const src = el && sourceAbove(el);
    if (src) return src;
  }
  let tries = 0;
  for (const el of document.querySelectorAll('div')) {
    if (!fiberOf(el)) continue;
    const src = sourceAbove(el);
    if (src || ++tries >= LIMITS.relayMaxTries) return src;
  }
  return undefined;
}

function getRelaySource(): RelaySource | undefined {
  if (!relaySource && Date.now() >= relayRetryAt) {
    relaySource = findRelaySource();
    if (!relaySource) relayRetryAt = Date.now() + TIMINGS.relayRetryMs;
  }
  return relaySource;
}

export function readFromRelay<T>(read: (src: RelaySource) => T): T | null {
  const src = getRelaySource();
  if (!src) return null;
  try {
    return read(src);
  } catch {
    relaySource = undefined;
    return null;
  }
}
