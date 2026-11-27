type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, string | number | boolean | EventListener | undefined> & { class?: string };

/** Hyperscript tí hon: tạo DOM an toàn (text luôn là textContent, không innerHTML). */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs | null = null, ...children: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
      else if (k === 'class') el.className = String(v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(typeof c === 'object' ? c : String(c));
  }
  return el;
}

/** Icon SVG tĩnh do mình viết (không phải nội dung người dùng) ⇒ innerHTML an toàn. */
export function icon(name: keyof typeof ICONS, cls = 'ic'): HTMLSpanElement {
  const s = document.createElement('span');
  s.className = cls;
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = ICONS[name];
  return s;
}

const svg = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const ICONS = {
  lotus: svg('<path d="M12 20c-4 0-8-2-9-6 3 0 6 1 9 4 3-3 6-4 9-4-1 4-5 6-9 6z"/><path d="M12 18c-2-2-3-5-2-9 1 1 2 2 2 3 0-1 1-2 2-3 1 4 0 7-2 9z"/><path d="M8 15c-2-2-2-5-1-7 2 1 3 3 3 5M16 15c2-2 2-5 1-7-2 1-3 3-3 5"/>'),
  incense: svg('<path d="M9 21h6M8 18h8l-1 3H9zM10 18V8M12 18V6M14 18V8"/><path d="M12 4c0-1 1-1.5 1-2.5M10 6c0-1 .8-1.5.8-2.3M14 6c0-1 .8-1.5.8-2.3"/>'),
  bell: svg('<path d="M12 3v2M6 17h12l-1.5-2V10a4.5 4.5 0 0 0-9 0v5z"/><path d="M10 20a2 2 0 0 0 4 0"/>'),
  flower: svg('<circle cx="12" cy="9" r="2"/><path d="M12 7c-1-3 2-4 2-1M14 9c3-1 4 2 1 2M12 11c1 3-2 4-2 1M10 9c-3 1-4-2-1-2"/><path d="M12 11v10M12 17c-2 0-3-1-4-3M12 19c2 0 3-1 4-3"/>'),
  fruit: svg('<circle cx="9" cy="14" r="4"/><circle cx="15" cy="14" r="4"/><circle cx="12" cy="9" r="3.5"/><path d="M12 5.5V3"/>'),
  lamp: svg('<path d="M6 16h12l-2 4H8z"/><path d="M12 15c-2-1.5-2-4 0-7 2 3 2 5.5 0 7z"/>'),
  pen: svg('<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/>'),
  gate: svg('<path d="M3 8l9-4 9 4M5 8v12M19 8v12M9 20v-6h6v6M3 20h18"/>'),
  court: svg('<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M12 4v16M4 12h16"/>'),
  eye: svg('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  hall: svg('<path d="M2 10l10-6 10 6M4 10h16M6 10v9M18 10v9M10 19v-5h4v5M3 19h18"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  people: svg('<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.5c3 0 5.5 1.8 5.5 4.5"/>'),
  sound: svg('<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>'),
  mute: svg('<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  map: svg('<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>'),
};

let toastBox: HTMLElement | null = null;
export function toast(msg: string, kind: 'info' | 'error' = 'info', ms = 3200): void {
  if (!toastBox) {
    toastBox = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
    document.body.append(toastBox);
  }
  const t = h('div', { class: `toast toast--${kind}` }, msg);
  toastBox.append(t);
  requestAnimationFrame(() => t.classList.add('in'));
  setTimeout(() => {
    t.classList.remove('in');
    setTimeout(() => t.remove(), 400);
  }, ms);
}

export function loader(text: string): HTMLElement {
  return h('div', { class: 'loader' }, h('div', { class: 'loader__lotus' }, icon('lotus', 'ic ic--xl')), h('p', null, text));
}

export const fmt = (n: number) => n.toLocaleString('vi-VN');

/** Kiểm tra trình duyệt có WebGL không. */
export function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}
