import { BADGE_CONFIG, DNR_RULE_IDS, STORAGE_KEYS } from '@shared/config/constants';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeChrome, type FakeChrome } from './helpers/fake-chrome';

const task = (n: number) => ({ url: `https://scontent.cdninstagram.com/${n}.jpg`, filename: `StoryVault/u/${n}.jpg` });
const flush = () => new Promise((r) => setTimeout(r, 0));

let chrome: FakeChrome;

async function startWorker(c: FakeChrome) {
  chrome = c;
  vi.stubGlobal('chrome', c);
  vi.resetModules();
  await import('../src/background/index');
  await flush();
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('StoryVault background worker', () => {
  it('runs at most 3 concurrent downloads and queues the rest', async () => {
    await startWorker(fakeChrome());
    await chrome.runtime.deliver({ type: 'DOWNLOAD_MEDIA', payload: { tasks: [1, 2, 3, 4, 5].map(task) } });
    await flush();
    expect(chrome.downloads.download).toHaveBeenCalledTimes(3);
    await chrome.downloads.finish(1);
    await flush();
    expect(chrome.downloads.download).toHaveBeenCalledTimes(4);
  });

  it('blocks non-Instagram media URLs', async () => {
    await startWorker(fakeChrome());
    for (const bad of ['https://evil.test/x.jpg', 'https://cdninstagram.com.evil.test/x.jpg', 'http://scontent.cdninstagram.com/x.jpg', 'javascript:alert(1)']) {
      const res = await chrome.runtime.deliver({ type: 'DOWNLOAD_MEDIA', payload: { tasks: [{ url: bad, filename: 'StoryVault/x.jpg' }] } });
      expect(res).toEqual({ ok: false, error: 'StoryVault only downloads media from Instagram.' });
    }
    await flush();
    expect(chrome.downloads.download).not.toHaveBeenCalled();
  });

  it('arms story seen block, CDN referer rule, and ANON badge by default', async () => {
    const c = fakeChrome();
    await startWorker(c);
    await flush();
    const added = c.declarativeNetRequest.updateSessionRules.mock.calls.flatMap(([u]: any[]) => u.addRules ?? []);
    const ids = new Set(added.map((r: chrome.declarativeNetRequest.Rule) => r.id));
    expect(ids.has(DNR_RULE_IDS.storySeenBlock)).toBe(true);
    expect(ids.has(DNR_RULE_IDS.cdnReferer)).toBe(true);
    expect(c.action.setBadgeText).toHaveBeenCalledWith({ text: BADGE_CONFIG.anonText });
  });

  it('disables story seen block and clears badge when stories.anon is false', async () => {
    const c = fakeChrome();
    c.storage.sync.data[STORAGE_KEYS.settings] = { 'stories.anon': false };
    await startWorker(c);
    await flush();
    const added = c.declarativeNetRequest.updateSessionRules.mock.calls.flatMap(([u]: any[]) => u.addRules ?? []);
    const ids = new Set(added.map((r: chrome.declarativeNetRequest.Rule) => r.id));
    expect(ids.has(DNR_RULE_IDS.storySeenBlock)).toBe(false);
    expect(ids.has(DNR_RULE_IDS.cdnReferer)).toBe(true);
    expect(c.action.setBadgeText).toHaveBeenCalledWith({ text: '' });
  });

  it('tracks and resets blocked story views in session storage without losing concurrent increments', async () => {
    await startWorker(fakeChrome());
    expect(await chrome.runtime.deliver({ type: 'GET_BLOCKED_COUNT' })).toEqual({ count: 0 });
    await Promise.all([
      chrome.runtime.deliver({ type: 'SEEN_BLOCKED' }),
      chrome.runtime.deliver({ type: 'SEEN_BLOCKED' }),
      chrome.runtime.deliver({ type: 'SEEN_BLOCKED' }),
    ]);
    expect(await chrome.runtime.deliver({ type: 'GET_BLOCKED_COUNT' })).toEqual({ count: 3 });
    expect(await chrome.runtime.deliver({ type: 'RESET_BLOCKED_COUNT' })).toEqual({ count: 0 });
  });

  it('rejects empty or malformed download payloads safely', async () => {
    await startWorker(fakeChrome());
    expect(await chrome.runtime.deliver({ type: 'DOWNLOAD_MEDIA', payload: { tasks: [] } })).toEqual({
      ok: false,
      error: 'Nothing to download.',
    });
    expect(await chrome.runtime.deliver({ type: 'DOWNLOAD_MEDIA', payload: { tasks: [{ url: 123 }] } })).toEqual({
      ok: false,
      error: 'Invalid download payload.',
    });
    expect(await chrome.runtime.deliver({ type: 'DOWNLOAD_MEDIA', payload: {} })).toEqual({
      ok: false,
      error: 'Nothing to download.',
    });
  });
});
