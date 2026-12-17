import { h, fmt, toast } from './dom';
import { openModal, swatch } from './modal';
import { CATEGORY_LABEL, CATALOG, type CatalogItem, type ItemCategory } from '../data/catalog';
import { buy, getInventory, getShop, owned, saveAvatar, type Inventory } from '../lib/shop';
import { HAIR_COLORS, SKINS, type Avatar, type Hair } from '../sim/avatar';
import { ritualsFor, type Ritual } from '../data/rituals';
import { hasVietnameseVoice } from '../lib/chant';

// ───────────────────────── Cửa hàng ─────────────────────────

const TABS: ItemCategory[] = ['beads', 'bracelet', 'flower', 'fruit', 'lamp', 'outfit'];

export async function openShop(startTab: ItemCategory = 'beads', onChange?: (inv: Inventory) => void): Promise<void> {
  const [items, inv0] = await Promise.all([getShop(), getInventory().catch(() => ({}) as Inventory)]);
  let inv = inv0;
  let tab = startTab;
  const grid = h('div', { class: 'shop__grid' });
  const tabs = h('div', { class: 'tabs', role: 'tablist' });
  const draw = () => {
    tabs.replaceChildren(
      ...TABS.map((c) => h('button', { class: c === tab ? 'on' : '', role: 'tab', 'aria-selected': String(c === tab), onclick: () => ((tab = c), draw()) }, CATEGORY_LABEL[c])),
    );
    grid.replaceChildren(...items.filter((i) => i.category === tab).map(card));
  };
  const card = (it: CatalogItem) => {
    const have = inv[it.id] ?? 0;
    const ownedWear = !it.consumable && (it.free || have > 0);
    const qty = h('input', { type: 'number', min: 1, max: 20, value: 1, class: 'qty', 'aria-label': 'Số lượng' });
    const btn = h('button', { class: 'btn btn--gold btn--sm', disabled: ownedWear }, ownedWear ? 'Đã có' : `${fmt(it.price)} Liên Hoa`);
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        const n = it.consumable ? Math.max(1, Math.min(20, Number(qty.value) || 1)) : 1;
        const r = await buy(it.id, n);
        inv = { ...inv, [it.id]: r.qty };
        toast(`Đã thỉnh ${it.name}. Còn ${fmt(r.balance)} Liên Hoa.`);
        onChange?.(inv);
        draw();
      } catch (e) {
        toast((e as Error).message, 'error');
        btn.disabled = false;
      }
    });
    return h('article', { class: 'item' },
      h('div', { class: `item__art item__art--${it.category}` }, swatch(it.color, 'item__dot')),
      h('h3', null, it.name),
      h('p', { class: 'muted' }, it.desc),
      h('div', { class: 'row row--between' },
        it.consumable ? h('small', { class: 'muted' }, `Đang có: ${have}`) : h('small', { class: 'muted' }, it.free ? 'Miễn phí' : ''),
        h('div', { class: 'row' }, it.consumable ? qty : null, btn),
      ),
    );
  };
  draw();
  openModal('Cửa hàng vật phẩm', h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'Vật phẩm thỉnh bằng điểm Liên Hoa (điểm ảo, nhận miễn phí mỗi ngày).'), tabs, grid), { wide: true });
}

// ───────────────────────── Nhân vật ─────────────────────────

export async function openAvatar(current: Avatar, onSave: (a: Avatar) => void): Promise<void> {
  const inv = await getInventory().catch(() => ({}) as Inventory);
  const a: Avatar = { ...current };
  const body = h('div', { class: 'stack avatar' });
  const pickRow = <T,>(label: string, values: T[], cur: () => T, set: (v: T) => void, render: (v: T) => Node) =>
    h('fieldset', { class: 'pick' }, h('legend', null, label),
      ...values.map((v) => {
        const b = h('button', { type: 'button', class: cur() === v ? 'on' : '' }, render(v));
        b.addEventListener('click', () => {
          set(v);
          draw();
        });
        return b;
      }),
    );
  const itemRow = (label: string, cat: ItemCategory, key: 'outfit' | 'beads' | 'bracelet', allowNone: boolean) => {
    const list = owned(inv, cat);
    const values: (string | null)[] = [...(allowNone ? [null] : []), ...list.map((i) => i.id)];
    return pickRow(label, values, () => a[key] as string | null, (v) => ((a as unknown as Record<string, unknown>)[key] = v ?? (allowNone ? null : 'thuong-phuc')), (v) => {
      if (!v) return document.createTextNode('Không');
      const it = CATALOG.find((i) => i.id === v)!;
      return h('span', { class: 'row' }, swatch(it.color), it.name);
    });
  };
  const draw = () =>
    body.replaceChildren(
      pickRow('Giới tính', ['male', 'female'] as const as unknown as ('male' | 'female')[], () => a.gender, (v) => (a.gender = v), (v) => document.createTextNode(v === 'male' ? 'Nam' : 'Nữ')),
      pickRow('Màu da', SKINS, () => a.skin, (v) => (a.skin = v), (v) => swatch(v)),
      pickRow('Kiểu tóc', ['short', 'bun', 'long', 'bald'] as Hair[], () => a.hair, (v) => (a.hair = v), (v) => document.createTextNode({ short: 'Ngắn', bun: 'Búi', long: 'Dài', bald: 'Cạo' }[v])),
      pickRow('Màu tóc', HAIR_COLORS, () => a.hairColor, (v) => (a.hairColor = v), (v) => swatch(v)),
      h('label', { class: 'pick' }, `Chiều cao: ${a.height.toFixed(2)} m`, (() => {
        const r = h('input', { type: 'range', min: 1.5, max: 1.9, step: 0.01, value: a.height });
        r.addEventListener('change', () => {
          a.height = Number(r.value);
          draw();
        });
        return r;
      })()),
      itemRow('Trang phục', 'outfit', 'outfit', false),
      itemRow('Chuỗi hạt', 'beads', 'beads', true),
      itemRow('Vòng tay', 'bracelet', 'bracelet', true),
      h('p', { class: 'muted' }, 'Muốn thêm trang phục, chuỗi hạt? Thỉnh trong Cửa hàng.'),
      (() => {
        const b = h('button', { class: 'btn btn--gold btn--block' }, 'Lưu nhân vật');
        b.addEventListener('click', async () => {
          b.disabled = true;
          try {
            await saveAvatar(a);
            onSave({ ...a });
            m.close();
            toast('Đã lưu nhân vật.');
          } catch (e) {
            toast((e as Error).message, 'error');
            b.disabled = false;
          }
        });
        return b;
      })(),
    );
  draw();
  const m = openModal('Nhân vật của bạn', body, { wide: true });
}

// ───────────────────────── Phước sương ─────────────────────────

export function openDonate(balance: number, onGive: (amount: number) => Promise<void>): void {
  let amount = 20;
  const input = h('input', { type: 'number', min: 1, max: 10000, value: amount, 'aria-label': 'Số điểm' });
  input.addEventListener('input', () => (amount = Number(input.value) || 0));
  const presets = h('div', { class: 'row' }, ...[10, 20, 50, 100, 500].map((n) => h('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => ((amount = n), (input.value = String(n))) }, fmt(n))));
  const btn = h('button', { class: 'btn btn--gold btn--block' }, 'Gieo điểm');
  const m = openModal('Thùng phước sương', h('div', { class: 'stack' },
    h('p', { class: 'muted' }, `Số dư: ${fmt(balance)} Liên Hoa. Nhân vật của bạn sẽ bước tới thùng phước sương và gieo điểm.`),
    h('p', { class: 'muted' }, 'Liên Hoa là điểm tích trong trò chơi — không phải tiền, không chuyển cho chùa hay tổ chức nào.'),
    presets, input, btn,
  ));
  btn.addEventListener('click', async () => {
    if (amount < 1 || amount > 10000) return toast('Số điểm từ 1 đến 10.000', 'error');
    btn.disabled = true;
    m.close();
    await onGive(Math.floor(amount));
  });
}

// ───────────────────────── Tụng kinh ─────────────────────────

export interface ChantUI {
  el: HTMLElement;
  show(): void;
  hide(): void;
  setLine(i: number): void;
  setPlaying(r: Ritual | null): void;
}

export function chantPanel(sect: string, onStart: (r: Ritual, voice: boolean) => void, onStop: () => void): ChantUI {
  const rituals = ritualsFor(sect);
  let current: Ritual | null = null;
  const voice = h('input', { type: 'checkbox', checked: true });
  const lines = h('ol', { class: 'chant__lines' });
  const list = h('div', { class: 'chant__list' },
    ...rituals.map((r) =>
      h('button', { class: 'chant__item', onclick: () => onStart(r, voice.checked) },
        h('b', null, r.name), h('small', null, r.desc),
      ),
    ),
  );
  const stop = h('button', { class: 'btn btn--ghost btn--block', hidden: true, onclick: onStop }, 'Dừng tụng');
  const el = h('aside', { class: 'panel chant', hidden: true },
    h('div', { class: 'row row--between' }, h('h2', null, 'Tụng kinh'), h('button', { class: 'iconbtn', 'aria-label': 'Đóng', onclick: () => (el.hidden = true) }, '×')),
    list,
    h('label', { class: 'check' }, voice, hasVietnameseVoice() ? ' Giọng đọc' : ' Giọng đọc (máy chưa có giọng tiếng Việt — dùng giọng ngân)'),
    lines,
    stop,
  );
  return {
    el,
    show: () => (el.hidden = false),
    hide: () => (el.hidden = true),
    setPlaying(r) {
      current = r;
      list.hidden = !!r;
      stop.hidden = !r;
      lines.replaceChildren(...(r ? r.lines.map((l) => h('li', null, l.text)) : []));
    },
    setLine(i) {
      if (!current) return;
      [...lines.children].forEach((li, k) => li.classList.toggle('on', k === i));
      (lines.children[i] as HTMLElement | undefined)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    },
  };
}
