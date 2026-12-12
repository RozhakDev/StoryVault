import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, loadSettings, normalizeSettings, saveSettings } from '@shared/storage/settings';
import { fakeChrome } from './helpers/fake-chrome';

afterEach(() => vi.unstubAllGlobals());

describe('StoryVault settings', () => {
  it('defaults anonymous mode and save HUD to ON', async () => {
    vi.stubGlobal('chrome', fakeChrome());
    const s = await loadSettings();
    expect(s).toEqual(DEFAULT_SETTINGS);
    expect(s['stories.anon']).toBe(true);
    expect(s['stories.download']).toBe(true);
    expect(s['stories.noAutoAdvance']).toBe(false);
  });

  it('rejects unknown keys and invalid types', () => {
    const out = normalizeSettings({ nope: true, 'stories.anon': false, 'stories.download': 'yes' });
    expect(out['stories.anon']).toBe(false);
    expect(out['stories.download']).toBe(true);
    expect('nope' in out).toBe(false);
  });

  it('persists patches to chrome.storage.sync', async () => {
    vi.stubGlobal('chrome', fakeChrome());
    const saved = await saveSettings({ 'stories.noAutoAdvance': true });
    expect(saved['stories.noAutoAdvance']).toBe(true);
  });
});
