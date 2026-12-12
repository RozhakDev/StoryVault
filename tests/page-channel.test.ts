import { afterEach, describe, expect, it, vi } from 'vitest';
import { acceptPort, HANDSHAKE, hooksFor, NO_PAGE_SETTINGS, offerPort, RETRY, toPageSettings } from '@shared/contracts/page-channel';
import { DEFAULT_SETTINGS } from '@shared/storage/settings';

class FakeWindow extends EventTarget {
  posted: unknown[] = [];
  postMessage(data: unknown, _origin: string, ports: MessagePort[] = []) {
    this.posted.push(data);
    setTimeout(() => {
      const e = new Event('message');
      Object.assign(e, { data, ports, source: this });
      this.dispatchEvent(e);
    });
  }
}

const open: MessagePort[] = [];
afterEach(() => open.splice(0).forEach((p) => p.close()));

describe('StoryVault page-channel', () => {
  it('arms net hook by default and patches nothing when off', () => {
    expect(hooksFor(NO_PAGE_SETTINGS)).toEqual([]);
    expect(hooksFor(toPageSettings(DEFAULT_SETTINGS))).toEqual(['net']);
  });

  it('establishes private MessagePort hidden from page scripts', async () => {
    const win = new FakeWindow();
    let pageSaw = 0;
    let connected = false;
    offerPort(win as unknown as Window, (p) => {
      open.push(p);
      connected = true;
    });
    acceptPort(win as unknown as Window, (p) => {
      open.push(p);
      p.postMessage({ t: 'init' });
    });
    win.addEventListener('message', () => pageSaw++);
    await vi.waitFor(() => expect(connected).toBe(true));
    expect(win.posted).toEqual([HANDSHAKE]);
    expect(pageSaw).toBe(0);
    expect(RETRY).toBe('sv-port?');
  });
});
