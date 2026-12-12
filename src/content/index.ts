import {
  sendBackgroundMessage,
  type ActionResponse,
  type StoryStateResponse,
  type TabMessage,
} from '@shared/contracts/messages';
import { loadSettings, onSettingsChanged, type StoryVaultSettings } from '@shared/storage/settings';
import { connectPage, onPage, sendPageSettings } from './core/bridge';
import { currentRoute } from './core/router';
import { setSettings } from './core/state';
import { downloadAllStories, downloadCurrentStory } from './features/story/downloader';
import { storyNoAdvance } from './features/story/no-advance';
import { contextFor, findActiveStoryMedia, resolveStory } from './features/story/resolve';
import { storyToolbar, type StoryFeature } from './features/story/toolbar';

connectPage();
onPage('seen-blocked', () => {
  void sendBackgroundMessage({ type: 'SEEN_BLOCKED' }).catch(() => {});
});

const FEATURES: StoryFeature[] = [storyToolbar, storyNoAdvance];
const running = new Map<string, () => void>();

function sync(s: StoryVaultSettings): void {
  setSettings(s);
  sendPageSettings(s);

  for (const f of FEATURES) {
    const on = f.isEnabled(s);
    const stop = running.get(f.id);
    try {
      if (on && !stop) running.set(f.id, f.start());
      else if (!on && stop) {
        stop();
        running.delete(f.id);
      }
      if (on) f.onSettings?.(s);
    } catch (e) {
      console.warn(`[StoryVault] feature ${f.id} failed`, e);
    }
  }
}

async function getStoryState(): Promise<StoryStateResponse> {
  const route = currentRoute();
  if (route.kind !== 'stories' && route.kind !== 'highlight') {
    return { kind: 'other', trayCount: 0, hasMedia: false };
  }
  const el = findActiveStoryMedia();
  const ctx = el ? contextFor(el) : null;
  let trayCount = 0;
  let username = route.username;
  if (ctx) {
    try {
      const target = await resolveStory(ctx, true);
      trayCount = target.tray.length;
      if (!username && target.story.username && target.story.username !== 'unknown') {
        username = target.story.username;
      }
    } catch {
    }
  }
  return { kind: route.kind, username, trayCount, hasMedia: !!ctx };
}

async function triggerPopupSave(all: boolean): Promise<ActionResponse> {
  const el = findActiveStoryMedia();
  const ctx = el ? contextFor(el) : null;
  if (!ctx) return { ok: false, error: 'No active story found on this tab.' };
  return all ? downloadAllStories(ctx) : downloadCurrentStory(ctx);
}

chrome.runtime.onMessage.addListener((msg: TabMessage, _sender, reply) => {
  if (msg?.type === 'GET_STORY_STATE') {
    void getStoryState()
      .then(reply)
      .catch(() => reply({ kind: 'other', trayCount: 0, hasMedia: false } satisfies StoryStateResponse));
    return true;
  }
  if (msg?.type === 'SAVE_ACTIVE_STORY') {
    void triggerPopupSave(false)
      .then(reply)
      .catch((e) => reply({ ok: false, error: (e as Error)?.message || 'Save failed.' } satisfies ActionResponse));
    return true;
  }
  if (msg?.type === 'SAVE_ACTIVE_TRAY') {
    void triggerPopupSave(true)
      .then(reply)
      .catch((e) => reply({ ok: false, error: (e as Error)?.message || 'Save failed.' } satisfies ActionResponse));
    return true;
  }
  return false;
});

function whenBody(): Promise<void> {
  return document.body
    ? Promise.resolve()
    : new Promise((r) => document.addEventListener('DOMContentLoaded', () => r(), { once: true }));
}

async function boot(): Promise<void> {
  const settings = await loadSettings();
  sendPageSettings(settings);
  await whenBody();
  sync(settings);
  onSettingsChanged(sync);
}

boot().catch((e) => console.warn('[StoryVault] boot failed', e));
