import { LIMITS, TIMINGS } from '@shared/config/constants';
import { isExtensionContextValid } from '@shared/contracts/messages';
import type { StoryVaultSettings } from '@shared/storage/settings';
import { onHover, type HoveredMedia } from '../../core/hover';
import { getSettings } from '../../core/state';
import { h, iconButton, uiLayer } from '../../ui/shadow-ui';
import { downloadAllStories, downloadCurrentStory, hasMultipleStories } from './downloader';
import { contextFor, resolveStory } from './resolve';

export interface StoryFeature {
  id: string;
  isEnabled(s: StoryVaultSettings): boolean;
  start(): () => void;
  onSettings?(s: StoryVaultSettings): void;
}

let syncActivePill: ((s: StoryVaultSettings) => void) | undefined;

export const storyToolbar: StoryFeature = {
  id: 'story-hud',
  isEnabled: (s) => s['stories.download'],
  start() {
    const hud = h('div', { class: 'sv-hud', role: 'toolbar', 'aria-label': 'StoryVault' });
    uiLayer().append(hud);

    let boundEl: Element | null = null;
    let dwell: number | undefined;
    let vaultPill: HTMLElement | null = null;

    const syncVaultPill = (s: StoryVaultSettings): void => {
      if (!vaultPill) return;
      const on = s['stories.anon'];
      vaultPill.classList.toggle('is-on', on);
      vaultPill.title = on ? 'Stealth mode is ON (views hidden)' : 'Standard mode (views visible)';
      vaultPill.textContent = on ? 'Stealth' : 'Visible';
    };

    const place = (rect: DOMRect): void => {
      const top = Math.max(8, rect.top + LIMITS.storyHeaderOffsetPx);
      const right = Math.max(8, innerWidth - rect.right + 8);
      hud.style.top = `${top}px`;
      hud.style.right = `${right}px`;
      hud.classList.toggle('is-visible', rect.bottom - top > LIMITS.minVisibleToolbarSpacePx);
    };

    const off = onHover((hv: HoveredMedia | null) => {
      if (!isExtensionContextValid()) {
        hud.remove();
        off();
        return;
      }
      if (!hv) {
        hud.classList.remove('is-visible');
        boundEl = null;
        clearTimeout(dwell);
        return;
      }
      if (hv.el !== boundEl) {
        boundEl = hv.el;
        clearTimeout(dwell);
        const ctx = contextFor(hv.el);
        if (!ctx) {
          hud.replaceChildren();
          hud.classList.remove('is-visible');
          vaultPill = null;
          return;
        }
        vaultPill = h('span', { class: 'sv-vault-pill' });
        syncVaultPill(getSettings());
        const dlAll = iconButton('downloadAll', 'Save all stories in tray', () => void downloadAllStories(ctx), 'is-hidden');
        const dlOne = iconButton('download', 'Save this story', () => void downloadCurrentStory(ctx));
        hud.replaceChildren(vaultPill, dlAll, dlOne);

        dwell = window.setTimeout(() => {
          hasMultipleStories(ctx, true).then((multi) => multi && dlAll.classList.remove('is-hidden'));
          resolveStory(ctx, true).catch(() => {});
        }, TIMINGS.toolbarDwellMs);
      }
      if (hud.childElementCount) place(hv.rect);
    });

    syncActivePill = syncVaultPill;

    return () => {
      off();
      clearTimeout(dwell);
      syncActivePill = undefined;
      hud.remove();
    };
  },
  onSettings(s: StoryVaultSettings) {
    syncActivePill?.(s);
  },
};
