import { STORAGE_KEYS } from '@shared/config/constants';
import type { BlockedCountResponse, ExtensionMessage } from '@shared/contracts/messages';
import { loadSettings, onSettingsChanged, type StoryVaultSettings } from '@shared/storage/settings';
import { enqueueDownloads, registerDownloadListeners } from './download-manager';
import { syncActionBadge, syncNetworkRules } from './network-rules';

registerDownloadListeners();

let lastAnon: boolean | undefined;

function applySettings(s: StoryVaultSettings): void {
  syncActionBadge(s['stories.anon']);
  if (s['stories.anon'] !== lastAnon) {
    lastAnon = s['stories.anon'];
    syncNetworkRules(s).catch((e) => {
      lastAnon = undefined;
      console.warn('[StoryVault] DNR sync failed', e);
    });
  }
}

async function getBlockedCount(): Promise<number> {
  try {
    const res = await chrome.storage.session.get(STORAGE_KEYS.blockedCount);
    return Number(res[STORAGE_KEYS.blockedCount]) || 0;
  } catch {
    return 0;
  }
}

async function setBlockedCount(next: number): Promise<number> {
  await chrome.storage.session.set({ [STORAGE_KEYS.blockedCount]: next }).catch(() => {});
  return next;
}

chrome.runtime.onMessage.addListener((msg: ExtensionMessage, _sender, reply) => {
  if (msg?.type === 'DOWNLOAD_MEDIA') {
    reply(enqueueDownloads(msg.payload.tasks));
    return false;
  }
  if (msg?.type === 'SEEN_BLOCKED') {
    void getBlockedCount()
      .then((n) => setBlockedCount(n + 1))
      .then((count) => reply({ count } satisfies BlockedCountResponse));
    return true;
  }
  if (msg?.type === 'GET_BLOCKED_COUNT') {
    void getBlockedCount().then((count) => reply({ count } satisfies BlockedCountResponse));
    return true;
  }
  if (msg?.type === 'RESET_BLOCKED_COUNT') {
    void setBlockedCount(0).then((count) => reply({ count } satisfies BlockedCountResponse));
    return true;
  }
  return false;
});

chrome.runtime.onInstalled.addListener(async () => applySettings(await loadSettings()));
chrome.runtime.onStartup.addListener(async () => applySettings(await loadSettings()));
onSettingsChanged(applySettings);
loadSettings().then(applySettings);
