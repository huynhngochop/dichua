import { addPrayer, getPrayers, getTemple, joinTemple, offer, recordVisit, templeStats } from '../lib/api';
import { bell, chime, woodfish } from '../lib/audio';
import { getUser } from '../lib/auth';
import { fmt, h, icon, toast } from '../ui/dom';
import { navigate, type Page } from '../router';
import { SIZE_LABEL, type OfferingKind, type Prayer } from '../types';
import { createStage, nextFrame } from './stage';
import type { ViewName } from '../three/templeScene';

const OFFER_TEXT: Record<OfferingKind, string> = {
  incense: 'thắp một nén hương',
  flower: 'dâng hoa',
  fruit: 'dâng quả',
  lamp: 'thắp đèn',
  bell: 'thỉnh chuông',
};

const temple: Page = async (el, { slug }) => {
  el.classList.add('page-stage');
  const data = await getTemple(slug);
  if (!data) {
    toast('Không tìm thấy chùa này.', 'error');
    navigate('/tong');
    return;
  }
  const { temple: t, sect } = data;
  document.title = `${t.name} · Đi Chùa`;
  const s = await createStage(el, `Đang mở cổng ${t.name}…`);
  if (!s) return;
  await nextFrame();
  const { createTempleScene } = await import('../three/templeScene');
  const scene = createTempleScene(s.engine, { ...t, style: sect.style }, 'gate');
  s.engine.start();
  s.ready();

  // ── Thông tin chùa
  const visitsEl = h('span', null, fmt(t.visit_count));
  const onlineEl = h('span', null, '1');
  const incenseEl = h('span', null, '–');
  s.hud.append(
    h('div', { class: 'panel info' },
      h('a', { class: 'link-back', href: `#/tong/${sect.id}` }, icon('back'), ` Bản đồ ${sect.name}`),
      h('h1', null, t.name),
      h('p', { class: 'muted' }, `${SIZE_LABEL[t.size]} · ${t.province}`),
      h('div', { class: 'chips' },
        h('span', { class: 'chip', title: 'Đang viếng' }, icon('people'), onlineEl, ' đang viếng'),
        h('span', { class: 'chip', title: 'Tổng lượt viếng' }, icon('eye'), visitsEl, ' lượt'),
        h('span', { class: 'chip', title: 'Nén hương hôm nay' }, icon('incense'), incenseEl, ' nén hôm nay'),
      ),
    ),
  );
  recordVisit(t).then((n) => (visitsEl.textContent = fmt(n))).catch(() => {});
  templeStats(t.id).then((st) => st && (incenseEl.textContent = fmt(st.incense_today))).catch(() => {});

  // ── Chuyển góc nhìn
  let view: ViewName = 'gate';
  const viewBtns: Partial<Record<ViewName, HTMLButtonElement>> = {};
  const go = async (v: ViewName) => {
    view = v;
    Object.entries(viewBtns).forEach(([k, b]) => b!.classList.toggle('on', k === v));
    await scene.go(v);
  };
  const views: [ViewName, keyof typeof import('../ui/dom').ICONS, string][] = [
    ['gate', 'gate', 'Cổng'],
    ['court', 'court', 'Sân chùa'],
    ['garden', 'eye', 'Toàn cảnh'],
    ['inside', 'hall', 'Chánh điện'],
  ];
  s.hud.append(
    h('nav', { class: 'panel views', 'aria-label': 'Góc nhìn' },
      ...views.map(([v, ic, label]) => {
        const b = h('button', { class: v === 'gate' ? 'on' : '', onclick: () => void go(v) }, icon(ic), h('span', null, label));
        viewBtns[v] = b;
        return b;
      }),
    ),
  );

  // ── Cúng dường
  const needInside = async () => {
    if (view !== 'inside') await go('inside');
  };
  const doOffer = async (kind: OfferingKind, effect: () => void, sound: () => void) => {
    await needInside();
    effect();
    sound();
    try {
      await offer(t.id, kind);
      if (kind === 'incense') incenseEl.textContent = fmt((parseInt(incenseEl.textContent!.replace(/\D/g, '')) || 0) + 1);
    } catch (e) {
      toast((e as Error).message || 'Chưa ghi nhận được, thử lại sau.', 'error');
    }
  };
  const act = (ic: Parameters<typeof icon>[0], label: string, fn: () => void) =>
    h('button', { class: 'act', onclick: fn, title: label }, icon(ic), h('span', null, label));
  const prayerPanel = buildPrayerPanel(t.id);
  s.hud.append(
    h('div', { class: 'panel actions', role: 'toolbar', 'aria-label': 'Cúng dường' },
      act('incense', 'Thắp hương', () => void doOffer('incense', scene.lightIncense, woodfish)),
      act('bell', 'Thỉnh chuông', () => {
        scene.ringBell();
        bell();
        void offer(t.id, 'bell').catch(() => {});
      }),
      act('flower', 'Dâng hoa', () => void doOffer('flower', scene.offerFlower, chime)),
      act('fruit', 'Dâng quả', () => void doOffer('fruit', scene.offerFruit, chime)),
      act('lamp', 'Thắp đèn', () => void doOffer('lamp', scene.lightLamp, chime)),
      act('pen', 'Lời nguyện', () => prayerPanel.toggle()),
    ),
    prayerPanel.el,
  );

  // ── Realtime
  const leave = joinTemple(t.id, {
    onPresence: (n) => (onlineEl.textContent = fmt(Math.max(1, n))),
    onOffering: (kind, mine) => {
      if (mine) return;
      toast(`Một Phật tử vừa ${OFFER_TEXT[kind]}`);
      if (kind === 'incense') {
        scene.lightIncense();
        incenseEl.textContent = fmt((parseInt(incenseEl.textContent!.replace(/\D/g, '')) || 0) + 1);
      }
      if (kind === 'bell') scene.ringBell();
    },
    onPrayer: (p) => prayerPanel.prepend(p),
  });

  return () => {
    leave();
    scene.dispose();
    s.engine.dispose();
    document.title = 'Đi Chùa Online';
  };
};

function buildPrayerPanel(templeId: string) {
  const list = h('ul', { class: 'prayers__list' });
  const text = h('textarea', { maxlength: 280, rows: 3, placeholder: 'Con xin nguyện…', 'aria-label': 'Lời nguyện' });
  const pub = h('input', { type: 'checkbox', checked: true });
  const count = h('small', { class: 'muted' }, '0/280');
  text.addEventListener('input', () => (count.textContent = `${text.value.length}/280`));
  const form = h('form', { class: 'stack' },
    text,
    h('div', { class: 'row row--between' }, h('label', { class: 'check' }, pub, ' Công khai'), count),
    h('button', { class: 'btn btn--gold btn--block', type: 'submit' }, 'Gửi lời nguyện'),
  );
  const el = h('aside', { class: 'panel prayers', hidden: true },
    h('div', { class: 'row row--between' }, h('h2', null, 'Lời nguyện'), h('button', { class: 'iconbtn', 'aria-label': 'Đóng', onclick: () => (el.hidden = true) }, icon('close'))),
    form,
    list,
  );
  const item = (p: Prayer) =>
    h('li', null, h('p', null, p.content), h('small', null, `${p.display_name} · ${new Date(p.created_at).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}`));
  let loaded = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!text.value.trim()) return;
    try {
      const p = await addPrayer(templeId, text.value, pub.checked);
      if (pub.checked) list.prepend(item(p));
      text.value = '';
      count.textContent = '0/280';
      toast('Lời nguyện đã được gửi. Nam mô A Di Đà Phật.');
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  });
  return {
    el,
    toggle() {
      el.hidden = !el.hidden;
      if (!el.hidden && !loaded) {
        loaded = true;
        getPrayers(templeId).then((ps) => list.replaceChildren(...ps.map(item))).catch(() => {});
        if (!getUser()) text.disabled = true;
      }
    },
    prepend(p: Prayer) {
      if (loaded) list.prepend(item(p));
    },
  };
}

export default temple;
