import { TIMINGS } from '@shared/config/constants';
import { h, uiLayer } from './shadow-ui';

type ToastKind = 'info' | 'success' | 'error';

let stack: HTMLElement | undefined;

export function toast(message: string, kind: ToastKind = 'info', ms: number = TIMINGS.toastDefaultMs): { close: () => void } {
  if (!stack?.isConnected) {
    stack = h('div', { class: 'sv-toasts' });
    uiLayer().append(stack);
  }
  const el = h('div', { class: `sv-toast sv-toast--${kind}`, role: 'status' }, message);
  stack.append(el);
  requestAnimationFrame(() => el.classList.add('is-in'));
  const close = () => {
    el.classList.remove('is-in');
    setTimeout(() => el.remove(), TIMINGS.toastRemoveMs);
  };
  if (ms > 0) setTimeout(close, ms);
  return { close };
}
