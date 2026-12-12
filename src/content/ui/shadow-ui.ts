import hudCss from './hud.css?inline';

type Props = Record<string, unknown> & { class?: string; style?: Partial<CSSStyleDeclaration> };
type Child = Node | string | null | undefined | false;

const hosts = new WeakSet<Element>();
export const isOwnUi = (el: Element): boolean => hosts.has(el);

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = String(v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'html') el.innerHTML = String(v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k in el && typeof v !== 'string') Reflect.set(el, k, v);
    else el.setAttribute(k, String(v));
  }
  for (const c of children) if (c != null && c !== false) el.append(c);
  return el;
}

let sheetCache: CSSStyleSheet | undefined;
function attachStyles(root: ShadowRoot, hostCss: string): void {
  try {
    sheetCache ??= (() => {
      const s = new CSSStyleSheet();
      s.replaceSync(hudCss);
      return s;
    })();
    const extra = hostCss ? (() => { const s = new CSSStyleSheet(); s.replaceSync(hostCss); return s; })() : null;
    root.adoptedStyleSheets = extra ? [sheetCache, extra] : [sheetCache];
    return;
  } catch {
  }
  const style = document.createElement('style');
  style.textContent = hudCss + hostCss;
  root.append(style);
}

let layer: HTMLElement | undefined;

export function uiLayer(): HTMLElement {
  if (layer?.isConnected) return layer;
  layer = h('div', { class: 'sv-root' });
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'closed' });
  attachStyles(root, ':host { position: fixed; top: 0; left: 0; width: 0; height: 0; z-index: 2147483000; }');
  root.append(layer);
  hosts.add(host);
  (document.body ?? document.documentElement).append(host);
  return layer;
}

export function icon(svgPath: string, size = 16): string {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${svgPath}</svg>`;
}

export const SV_ICONS = {
  download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
  downloadAll: '<path d="M12 2v9"/><path d="m8 7 4 4 4-4"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 17.5h.01M11 17.5h.01"/>',
} as const;

export function iconButton(
  name: keyof typeof SV_ICONS,
  title: string,
  onClick: (e: MouseEvent) => void,
  extraClass = '',
): HTMLButtonElement {
  return h('button', {
    class: `sv-hud-btn ${extraClass}`.trim(),
    type: 'button',
    title,
    'aria-label': title,
    html: icon(SV_ICONS[name]),
    onClick: (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      onClick(e);
    },
  });
}
