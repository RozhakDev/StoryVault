import {
  hooksFor,
  NO_PAGE_SETTINGS,
  offerPort,
  type FromPageMessage,
  type PageSettings,
  type ToPageMessage,
} from '@shared/contracts/page-channel';
import { findReel, findUser } from '@shared/instagram/relay';
import { readFromRelay } from './relay-reader';
import { createNetState, installSeenBlocker } from './seen-blocker';
import { apply, natives } from './stealth';
import { fetchStoryTray } from './story-fetcher';

(() => {
  let settings: PageSettings = NO_PAGE_SETTINGS;
  let port: MessagePort | undefined;
  let netInstalled = false;
  const netState = createNetState();

  const send = (m: FromPageMessage) => port && apply(natives.portPost, port, [m]);

  function applySettings(next: PageSettings) {
    settings = next;
    if (!netInstalled && hooksFor(settings).includes('net')) {
      netInstalled = true;
      try {
        installSeenBlocker({
          state: netState,
          isAnon: () => settings.anonStories,
          onAsbd: (value) => send({ t: 'asbd', value }),
          onBlocked: () => send({ t: 'seen-blocked' }),
        });
      } catch {
      }
    }
  }

  const ops: Record<string, (a: Record<string, unknown>) => unknown> = {
    getUser: ({ username }) => readFromRelay((src) => findUser(src, String(username))),
    getReel: ({ id }) => readFromRelay((src) => findReel(src, String(id))),
    reelMedia: ({ id }) => fetchStoryTray(String(id), netState),
  };

  async function onRpc(m: Extract<ToPageMessage, { t: 'rpc' }>) {
    try {
      if (!Object.hasOwn(ops, m.op)) throw new Error(`Unknown op ${m.op}`);
      send({ t: 'rpc-reply', id: m.id, ok: true, result: await ops[m.op](m.args ?? {}) });
    } catch (err) {
      send({ t: 'rpc-reply', id: m.id, ok: false, error: String((err as Error)?.message ?? err) });
    }
  }

  offerPort(window, (p) => {
    port = p;
    p.onmessage = (e: MessageEvent) => {
      const m = e.data as ToPageMessage;
      if (m?.t === 'settings') applySettings(m.s);
      else if (m?.t === 'rpc') onRpc(m);
    };
  });
})();
