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

async function readBlockedCount(): Promise<number> {
  try {
    const res = await chrome.storage.session.get(STORAGE_KEYS.blockedCount);
    const val = Number(res[STORAGE_KEYS.blockedCount]);
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
  } catch {
    return 0;
  }
}

async function writeBlockedCount(next: number): Promise<number> {
  const safe = Number.isFinite(next) && next > 0 ? Math.floor(next) : 0;
  await chrome.storage.session.set({ [STORAGE_KEYS.blockedCount]: safe }).catch(() => {});
  return safe;
}

let counterChain: Promise<number> = Promise.resolve(0);

function serializeCounter(op: () => Promise<number>): Promise<number> {
  const next = counterChain.then(op, op);
  counterChain = next.catch(() => 0);
  return next;
}

chrome.runtime.onMessage.addListener((msg: ExtensionMessage, _sender, reply) => {
  if (!msg || typeof msg !== 'object') return false;

  if (msg.type === 'DOWNLOAD_MEDIA') {
    reply(enqueueDownloads(msg.payload?.tasks));
    return false;
  }
  if (msg.type === 'SEEN_BLOCKED') {
    void serializeCounter(async () => writeBlockedCount((await readBlockedCount()) + 1))
      .then((count) => reply({ count } satisfies BlockedCountResponse))
      .catch(() => reply({ count: 0 } satisfies BlockedCountResponse));
    return true;
  }
  if (msg.type === 'GET_BLOCKED_COUNT') {
    void serializeCounter(readBlockedCount)
      .then((count) => reply({ count } satisfies BlockedCountResponse))
      .catch(() => reply({ count: 0 } satisfies BlockedCountResponse));
    return true;
  }
  if (msg.type === 'RESET_BLOCKED_COUNT') {
    void serializeCounter(() => writeBlockedCount(0))
      .then((count) => reply({ count } satisfies BlockedCountResponse))
      .catch(() => reply({ count: 0 } satisfies BlockedCountResponse));
    return true;
  }
  return false;
});

const syncStoredSettings = () => {
  void loadSettings()
    .then(applySettings)
    .catch((e) => console.warn('[StoryVault] settings sync failed', e));
};

chrome.runtime.onInstalled.addListener(syncStoredSettings);
chrome.runtime.onStartup.addListener(syncStoredSettings);
onSettingsChanged(applySettings);
syncStoredSettings();
