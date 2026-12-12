import { IG_ORIGIN } from '@shared/config/instagram';
import {
  sendBackgroundMessage,
  sendTabMessage,
  type ActionResponse,
  type BlockedCountResponse,
  type StoryStateResponse,
} from '@shared/contracts/messages';
import { loadSettings, saveSettings, type StoryVaultSettings } from '@shared/storage/settings';
import { switchControl } from '@shared/ui/controls';

const $ = (id: string) => document.getElementById(id)!;

function renderMode(stealth: boolean): void {
  $('mode-stealth').setAttribute('aria-checked', String(stealth));
  $('mode-standard').setAttribute('aria-checked', String(!stealth));
  const hint = $('mode-hint');
  hint.textContent = stealth ? 'Views hidden' : 'Views visible';
  hint.classList.toggle('is-stealth', stealth);
}

function renderBlockedCount(count: number): void {
  const safe = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  const label = safe === 1 ? 'story view blocked this session' : 'story views blocked this session';
  $('blocked-text').replaceChildren(
    Object.assign(document.createElement('strong'), { id: 'blocked-count', textContent: String(safe) }),
    ` ${label}`,
  );
  ($('blocked-reset') as HTMLButtonElement).hidden = safe <= 0;
}

function showFeedback(text: string, isError = false): void {
  const el = $('action-feedback');
  el.textContent = text;
  el.classList.toggle('is-error', isError);
  el.hidden = !text;
}

function persistPatch(patch: Partial<StoryVaultSettings>): void {
  void saveSettings(patch).catch(() => {
    showFeedback('Could not save settings.', true);
  });
}

function renderContextAction(tab: chrome.tabs.Tab | undefined, story: StoryStateResponse | null): void {
  const onIg = !!tab?.url?.startsWith(IG_ORIGIN);
  const statusEl = $('status');
  const statusText = $('status-text');
  const actionStory = $('action-story');
  const actionIdle = $('action-ig-idle');
  const actionOpen = $('action-open-ig');
  const secAction = $('sec-action');

  statusEl.classList.toggle('is-active', onIg);
  actionStory.hidden = true;
  actionIdle.hidden = true;
  actionOpen.hidden = true;

  if (!onIg) {
    statusText.textContent = 'Not on Instagram';
    secAction.textContent = 'Quick action';
    actionOpen.hidden = false;
    return;
  }

  if (story === null) {
    statusText.textContent = 'Refresh needed';
    secAction.textContent = 'Quick action';
    actionOpen.hidden = false;
    $('btn-open-ig').replaceChildren('Reload Instagram tab');
    return;
  }

  if ((story.kind === 'stories' || story.kind === 'highlight') && story.hasMedia) {
    statusText.textContent = story.username ? `@${story.username}` : story.kind === 'highlight' ? 'Highlight' : 'Story';
    secAction.textContent = story.kind === 'highlight' ? 'Active highlight' : 'Active story';
    actionStory.hidden = false;
    const allBtn = $('btn-save-all') as HTMLButtonElement;
    const multi = story.trayCount > 1;
    allBtn.hidden = !multi;
    actionStory.classList.toggle('sv-actions--single', !multi);
    if (multi) $('btn-save-all-label').textContent = `Save all (${story.trayCount})`;
    return;
  }

  statusText.textContent = 'instagram.com';
  secAction.textContent = 'Active story';
  actionIdle.hidden = false;
}

async function init(): Promise<void> {
  const [settings, blocked, tabs] = await Promise.all([
    loadSettings(),
    sendBackgroundMessage<BlockedCountResponse>({ type: 'GET_BLOCKED_COUNT' }).catch(() => ({ count: 0 })),
    chrome.tabs.query({ active: true, currentWindow: true }).catch(() => [] as chrome.tabs.Tab[]),
  ]);

  const tab = tabs[0];

  renderMode(settings['stories.anon']);
  const setStealth = (next: boolean) => {
    renderMode(next);
    persistPatch({ 'stories.anon': next });
  };
  $('mode-stealth').addEventListener('click', () => setStealth(true));
  $('mode-standard').addEventListener('click', () => setStealth(false));

  renderBlockedCount(blocked.count);
  $('blocked-reset').addEventListener('click', async () => {
    const res = await sendBackgroundMessage<BlockedCountResponse>({ type: 'RESET_BLOCKED_COUNT' }).catch(() => ({ count: 0 }));
    renderBlockedCount(res.count);
  });

  let storyState: StoryStateResponse | null = null;
  if (tab?.id !== undefined && tab.url?.startsWith(IG_ORIGIN)) {
    storyState = await sendTabMessage<StoryStateResponse>(tab.id, { type: 'GET_STORY_STATE' }).catch(() => null);
  }
  renderContextAction(tab, storyState);

  const runSave = async (type: 'SAVE_ACTIVE_STORY' | 'SAVE_ACTIVE_TRAY', btn: HTMLButtonElement) => {
    if (tab?.id === undefined) return;
    btn.disabled = true;
    showFeedback('');
    try {
      const res = await sendTabMessage<ActionResponse>(tab.id, { type });
      if (!res?.ok) showFeedback(res?.error || 'Could not save story.', true);
      else showFeedback(type === 'SAVE_ACTIVE_STORY' ? 'Opening save dialog…' : 'Downloading story tray…');
    } catch {
      showFeedback('Reload the Instagram tab and try again.', true);
    } finally {
      btn.disabled = false;
    }
  };

  const saveOneBtn = $('btn-save-one') as HTMLButtonElement;
  const saveAllBtn = $('btn-save-all') as HTMLButtonElement;
  saveOneBtn.addEventListener('click', () => void runSave('SAVE_ACTIVE_STORY', saveOneBtn));
  saveAllBtn.addEventListener('click', () => void runSave('SAVE_ACTIVE_TRAY', saveAllBtn));

  $('btn-open-ig').addEventListener('click', () => {
    if (tab?.id !== undefined && tab.url?.startsWith(IG_ORIGIN)) {
      void chrome.tabs.reload(tab.id).catch(() => {});
    } else {
      void chrome.tabs.create({ url: IG_ORIGIN }).catch(() => {});
    }
    window.close();
  });

  $('download-switch').replaceChildren(
    switchControl('toggle-download', settings['stories.download'], 'Hover save toolbar', (v) => {
      persistPatch({ 'stories.download': v });
    }),
  );
  $('noadvance-switch').replaceChildren(
    switchControl('toggle-noadvance', settings['stories.noAutoAdvance'], 'Pause at story end', (v) => {
      persistPatch({ 'stories.noAutoAdvance': v });
    }),
  );

  try {
    $('version').textContent = `v${chrome.runtime.getManifest().version}`;
  } catch {
    $('version').textContent = '';
  }
}

init().catch(() => {
  showFeedback('Could not load extension state.', true);
});
