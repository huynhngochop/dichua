import { h, icon } from './dom';

/** Hộp thoại đơn giản: đóng bằng nút ×, phím Esc hoặc bấm nền. */
export function openModal(title: string, body: HTMLElement, opts: { wide?: boolean; onClose?: () => void } = {}): { el: HTMLElement; close(): void } {
  const close = () => {
    document.removeEventListener('keydown', onKey);
    wrap.remove();
    opts.onClose?.();
  };
  const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
  const box = h('div', { class: `modal panel${opts.wide ? ' modal--wide' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'row row--between modal__head' }, h('h2', null, title), h('button', { class: 'iconbtn', 'aria-label': 'Đóng', onclick: close }, icon('close'))),
    body,
  );
  const wrap = h('div', { class: 'modal-bg' }, box);
  wrap.addEventListener('click', (e) => e.target === wrap && close());
  document.addEventListener('keydown', onKey);
  document.body.append(wrap);
  (box.querySelector('button, input, select') as HTMLElement | null)?.focus();
  return { el: box, close };
}

export const swatch = (color: number, cls = 'swatch') => {
  const s = h('span', { class: cls, 'aria-hidden': 'true' });
  s.style.background = '#' + color.toString(16).padStart(6, '0');
  return s;
};
