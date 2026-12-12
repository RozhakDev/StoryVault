import { STORAGE_KEYS } from '../config/constants';

export const DEFAULT_SETTINGS = {
  'stories.anon': true,
  'stories.download': true,
  'stories.noAutoAdvance': false,
};

export type StoryVaultSettings = typeof DEFAULT_SETTINGS;
export type SettingKey = keyof StoryVaultSettings;

export function normalizeSettings(raw: unknown): StoryVaultSettings {
  const merged = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
  if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (Object.hasOwn(DEFAULT_SETTINGS, k) && typeof v === typeof DEFAULT_SETTINGS[k as SettingKey]) {
        merged[k] = v;
      }
    }
  }
  return merged as StoryVaultSettings;
}

export async function loadSettings(): Promise<StoryVaultSettings> {
  try {
    const res = await chrome.storage.sync.get(STORAGE_KEYS.settings);
    return normalizeSettings(res[STORAGE_KEYS.settings]);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(patch: Partial<StoryVaultSettings>): Promise<StoryVaultSettings> {
  const next = normalizeSettings({ ...(await loadSettings()), ...patch });
  await chrome.storage.sync.set({ [STORAGE_KEYS.settings]: next });
  return next;
}

export function onSettingsChanged(cb: (s: StoryVaultSettings) => void): () => void {
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === 'sync' && STORAGE_KEYS.settings in changes) {
      cb(normalizeSettings(changes[STORAGE_KEYS.settings].newValue));
    }
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
