import { DEFAULT_SETTINGS, type StoryVaultSettings } from '@shared/storage/settings';

let current: StoryVaultSettings = { ...DEFAULT_SETTINGS };

export function getSettings(): StoryVaultSettings {
  return current;
}

export function setSettings(next: StoryVaultSettings) {
  current = next;
}
