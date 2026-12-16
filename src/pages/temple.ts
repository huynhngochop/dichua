import { addPrayer, getPrayers, getTemple, joinTemple, offer, recordVisit, templeStats } from '../lib/api';
import { config } from '../lib/config';
import { bell, chime, onSoundChange, soundOn, woodfish } from '../lib/audio';
import { getUser } from '../lib/auth';
import { claimDaily, donate, getAvatar, getInventory, onBalance, useItem, type Inventory } from '../lib/shop';
import { MeditationMusic } from '../lib/music';
import { ChantPlayer } from '../lib/chant';
import { markDone, stamp } from '../lib/progress';
import { fmt, h, icon, toast } from '../ui/dom';
import { openModal, swatch } from '../ui/modal';
import { chantPanel, openAvatar, openDonate, openShop } from '../ui/panels';
import { navigate, type Page } from '../router';
import { SIZE_LABEL, type OfferingKind, type Prayer } from '../types';
import { CATALOG, type ItemCategory } from '../data/catalog';
import { createStage, nextFrame } from './stage';
import type { ViewName } from '../three/templeScene';

const OFFER_TEXT: Record<OfferingKind, string> = {
  votive: 'dâng sớ',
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
  const avatar = await getAvatar().catch(() => null);
  await nextFrame();
  const { createTempleScene } = await import('../three/templeScene');
  const scene = await createTempleScene(s.engine, { ...t, style: sect.style }, 'gate', { player: avatar });
  s.engine.start();
  s.ready();
  let myLook = avatar;

  // ── Thông tin chùa
  const visitsEl = h('span', null, fmt(t.visit_count));
  const onlineEl = h('span', null, '1');
  const incenseEl = h('span', null, '–');
  const donateEl = h('span', null, fmt(t.donation_total ?? 0));
  s.hud.append(
    h('div', { class: 'panel info' },
      h('a', { class: 'link-back', href: `#/tong/${sect.id}` }, icon('back'), ` Bản đồ ${sect.name}`),
      h('h1', null, t.name),
      h('p', { class: 'muted' }, `${SIZE_LABEL[t.size]} · ${t.province}`),
      h('div', { class: 'chips' },
        h('span', { class: 'chip', title: 'Đang viếng' }, icon('people'), onlineEl, ' đang viếng'),
        h('span', { class: 'chip', title: 'Tổng lượt viếng' }, icon('eye'), visitsEl, ' lượt'),
        h('span', { class: 'chip', title: 'Nén hương hôm nay' }, icon('incense'), incenseEl, ' nén'),
        h('span', { class: 'chip', title: 'Phước sương' }, icon('lotus'), donateEl, ' phước sương'),
      ),
    ),
  );
  stamp(t.id, t.name);
  recordVisit(t).then((n) => (visitsEl.textContent = fmt(n))).catch(() => {});
  templeStats(t.id).then((st) => st && (incenseEl.textContent = fmt(st.incense_today))).catch(() => {});
  const bump = (e: HTMLElement, n = 1) => (e.textContent = fmt((parseInt(e.textContent!.replace(/\D/g, '')) || 0) + n));

  // ── Ví Liên Hoa + nhạc thiền
  let balance = 0;
  let inv: Inventory = {};
  const balEl = h('b', null, '…');
  const music = new MeditationMusic();
  const musicBtn = h('button', { class: 'chip chip--btn', title: 'Nhạc thiền' }, icon('sound'), ' Nhạc thiền');
  const startMusic = () => {
    if (!soundOn() || music.playing) return;
    music.start(sect.style);
    musicBtn.classList.add('on');
  };
  musicBtn.addEventListener('click', () => {
    if (music.playing) {
      music.stop();
      musicBtn.classList.remove('on');
    } else startMusic();
  });
  const offSound = onSoundChange((on) => {
    if (!on) {
      music.stop();
      musicBtn.classList.remove('on');
    }
  });
  const offBal = onBalance((b) => {
    balance = b;
    balEl.textContent = fmt(b);
  });
  s.hud.append(
    h('div', { class: 'panel wallet' },
      h('button', { class: 'chip chip--btn', title: 'Ví Liên Hoa', onclick: () => void openShop('beads', (i) => (inv = i)) }, icon('lotus'), ' ', balEl, ' Liên Hoa'),
      musicBtn,
    ),
  );
  claimDaily()
    .then((w) => w.gift > 0 && toast(`Bạn nhận ${fmt(w.gift)} điểm Liên Hoa hôm nay.`))
    .catch(() => (balEl.textContent = '0'));
  getInventory().then((i) => (inv = i)).catch(() => {});
  // Trình duyệt chỉ cho phát âm thanh sau thao tác đầu tiên ⇒ bật nhạc ở lần bấm đầu
  const firstGesture = () => startMusic();
  s.stage.addEventListener('pointerdown', firstGesture, { once: true });

  // ── Góc nhìn
  const viewBtns: Partial<Record<ViewName | 'walk', HTMLButtonElement>> = {};
  const mark = (v: ViewName | 'walk') => {
    Object.entries(viewBtns).forEach(([k, b]) => b!.classList.toggle('on', k === v));
  };
  const go = async (v: ViewName | 'walk') => {
    mark(v);
    if (v === 'walk') await scene.follow();
    else await scene.go(v);
  };
  const views = ([
    ['walk', 'people', 'Đi bộ'],
    ['gate', 'gate', 'Cổng'],
    ['court', 'court', 'Sân chùa'],
    ['garden', 'eye', 'Toàn cảnh'],
    ['hall', 'hall', 'Chánh điện'],
    ['inside', 'eye', 'Bàn thờ chính'],
    ['guanyin', 'eye', 'Quan Âm'],
    ['ksitigarbha', 'eye', 'Địa Tạng'],
  ] as [ViewName | 'walk', Parameters<typeof icon>[0], string][]).filter(([v]) => v === 'walk' || scene.available.includes(v as ViewName));
  s.hud.append(
    h('nav', { class: 'panel views', 'aria-label': 'Góc nhìn' },
      ...views.map(([v, ic, label]) => {
        const b = h('button', { class: v === 'gate' ? 'on' : '', onclick: () => void go(v) }, icon(ic), h('span', null, label));
        viewBtns[v] = b;
        return b;
      }),
    ),
  );

  // ── Đi lại: bấm mặt đất / phím WASD, mũi tên
  const canvas = s.engine.renderer.domElement;
  let down = { x: 0, y: 0 };
  const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY });
  const onUp = (e: PointerEvent) => {
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    const r = canvas.getBoundingClientRect();
    // chạm bồ đoàn ⇒ tới ngồi; chạm mặt đất ⇒ đi tới
    const res = scene.tapScreen(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    if (res === 'taken') toast('Bồ đoàn này đã có người ngồi');
    else if (res === 'door') void scene.enterHall().then(() => scene.go('hall'));
    else if (res === 'sit') {
      mark('walk');
      standBtn.hidden = false;
    } else if (res === 'walk') {
      mark('walk');
      standBtn.hidden = true;
    }
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  const keys = new Set<string>();
  const applyKeys = () => {
    const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
    const r = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    scene.setInput(f, r);
    if (f || r) {
      mark('walk');
      standBtn.hidden = true;
    }
  };
  const isTyping = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
  const onKeyDown = (e: KeyboardEvent) => {
    if (isTyping(e)) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      keys.add(k);
      applyKeys();
      e.preventDefault();
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.key.toLowerCase());
    applyKeys();
  };
  addEventListener('keydown', onKeyDown);
  addEventListener('keyup', onKeyUp);

  // ── Hành động: nhân vật đi tới đúng chỗ rồi mới lễ
  const standBtn = h('button', { class: 'btn btn--gold btn--sm stand', hidden: true, onclick: () => { scene.standUp(); standBtn.hidden = true; chant.stop(); } }, 'Đứng dậy');
  s.hud.append(standBtn);
  const arrive = async (act: Parameters<typeof scene.perform>[0], hold?: number) => {
    mark('walk');
    const ok = await scene.perform(act, { hold });
    if (!ok) toast('Chỗ đó đang có người, mời bạn đợi giây lát rồi thử lại.');
    else if (!hold) standBtn.hidden = false;
    return ok;
  };

  const incense = async () => {
    if (!(await arrive('offer', 9))) return;
    scene.lightIncense();
    woodfish();
    offer(t.id, 'incense').then(() => bump(incenseEl)).catch((e) => toast(e.message, 'error'));
  };
  const useOffering = async (cat: Extract<ItemCategory, 'flower' | 'fruit' | 'lamp'>) => {
    const mine = CATALOG.filter((i) => i.category === cat && (inv[i.id] ?? 0) > 0);
    if (!mine.length) {
      toast('Bạn chưa có vật phẩm này — mời thỉnh trong Cửa hàng.');
      return void openShop(cat, (i) => (inv = i));
    }
    const pickOne = (id: string) => async () => {
      m.close();
      const it = CATALOG.find((i) => i.id === id)!;
      if (!(await arrive('offer', 6))) return;
      try {
        inv = { ...inv, [id]: await useItem(id, t.id) };
        if (cat === 'flower') scene.offerFlower(it.color);
        else if (cat === 'fruit') scene.offerFruit(it.color);
        else scene.lightLamp();
        chime();
      } catch (e) {
        toast((e as Error).message, 'error');
      }
    };
    const m = openModal('Chọn lễ vật', h('div', { class: 'stack' },
      ...mine.map((i) => h('button', { class: 'btn btn--ghost btn--block', onclick: pickOne(i.id) }, swatch(i.color), ` ${i.name} (${inv[i.id]})`)),
    ));
  };
  const giveDonation = () =>
    openDonate(balance, async (amount) => {
      if (!(await arrive('donate', 3.4))) return;
      try {
        const r = await donate(t.id, amount);
        scene.dropCoin();
        chime();
        toast(`Công đức ${fmt(amount)} Liên Hoa. Nam mô A Di Đà Phật.`);
        if (r.total) donateEl.textContent = fmt(Math.max(r.total, (t.donation_total ?? 0) + amount));
      } catch (e) {
        toast((e as Error).message, 'error');
      }
    });

  // ── Tụng kinh & ngồi thiền
  const chantUi = chantPanel(sect.style, (r, voice) => void startChant(r, voice), () => chant.stop());
  const chant = new ChantPlayer({
    onLine: (i) => chantUi.setLine(i),
    onEnd: () => {
      chantUi.setPlaying(null);
      music.duck(false);
      scene.standUp();
      standBtn.hidden = true;
    },
  });
  const startChant = async (r: Parameters<typeof chant.start>[0], voice: boolean) => {
    if (!soundOn()) return toast('Hãy bật âm thanh (biểu tượng loa ở thanh trên) để tụng kinh.');
    if (!(await arrive(r.pose === 'sit' ? 'sit' : 'chant'))) return;
    chantUi.setPlaying(r);
    music.duck(true);
    chant.start(r, voice);
  };

  const act = (ic: Parameters<typeof icon>[0], label: string, fn: () => void) =>
    h('button', { class: 'act', onclick: () => { startMusic(); fn(); }, title: label }, icon(ic), h('span', null, label));
  const prayerPanel = buildPrayerPanel(t.id);

  // Công quả quét sân: nhận chổi → quét lá → hốt → bỏ thùng rác → trả chổi
  const choreInfo = h('p', { class: 'muted' });
  const cBtn = (label: string, fn: () => Promise<unknown>) => {
    const b = h('button', { class: 'btn btn--ghost btn--sm' }, label);
    b.addEventListener('click', () => {
      b.disabled = true;
      void fn().finally(() => {
        b.disabled = false;
        drawChore();
      });
    });
    return b;
  };
  const chorePanel = h('div', { class: 'panel prayers', hidden: true, role: 'dialog', 'aria-label': 'Công quả quét sân' });
  let choreTimer = 0;
  function drawChore(): void {
    const c = scene.chores;
    const st = c.status();
    choreInfo.textContent = `Lá trên sân ${st.loose} · trong đống ${st.pile} · trên ky ${st.carried}`;
    const btns =
      c.phase === 'idle'
        ? [cBtn('Nhận chổi', () => c.take())]
        : [
            cBtn('Quét lá', async () => {
              if (!(await c.sweep())) toast('Sân đã sạch lá. Hốt đống lá rồi bỏ vào thùng rác nhé.');
            }),
            cBtn('Hốt lá', () => c.scoop()),
            cBtn('Bỏ thùng rác', async () => {
              const n = await c.dump();
              if (n > 0) {
                markDone('sweep');
                toast(`Đã dọn ${n} chiếc lá. Công quả tròn đầy!`);
              }
            }),
            cBtn('Trả chổi', () => c.giveBack()),
          ];
    chorePanel.replaceChildren(
      h('div', { class: 'row row--between' }, h('h2', null, 'Công quả quét sân'), h('button', { class: 'iconbtn', 'aria-label': 'Đóng', onclick: () => toggleChores(false) }, icon('close'))),
      choreInfo,
      h('div', { class: 'row' }, ...btns),
    );
  }
  function toggleChores(open = chorePanel.hidden): void {
    chorePanel.hidden = !open;
    clearInterval(choreTimer);
    if (!open) return;
    drawChore();
    void go('court');
    choreTimer = window.setInterval(() => {
      if (!chorePanel.isConnected || chorePanel.hidden) return clearInterval(choreTimer);
      const st = scene.chores.status();
      choreInfo.textContent = `Lá trên sân ${st.loose} · trong đống ${st.pile} · trên ky ${st.carried}`;
    }, 800);
  }
  s.hud.append(
    h('div', { class: 'panel actions', role: 'toolbar', 'aria-label': 'Cúng dường' },
      act('incense', 'Thắp hương', () => void incense()),
      act('bell', 'Thỉnh chuông', () => {
        scene.ringBell();
        bell();
        void offer(t.id, 'bell').catch(() => {});
      }),
      act('flower', 'Dâng hoa', () => void useOffering('flower')),
      act('fruit', 'Dâng quả', () => void useOffering('fruit')),
      act('lamp', 'Thắp đèn', () => void useOffering('lamp')),
      act('lotus', 'Phước sương', giveDonation),
      act('pen', 'Tụng kinh', () => chantUi.show()),
      act('hall', 'Ngồi thiền', () => void arrive('sit')),
      act('pen', 'Lời nguyện', () => prayerPanel.toggle()),
      act('people', 'Công quả', () => toggleChores()),
      act('map', 'Cửa hàng', () => void openShop('beads', (i) => (inv = i))),
      act('people', 'Nhân vật', () => myLook && void openAvatar(myLook, (a) => {
        myLook = a;
        scene.setAvatar(a);
        room.setAvatar(a);
      })),
    ),
    prayerPanel.el,
    chorePanel,
    chantUi.el,
  );

  // ── Realtime: người chơi khác, lễ vật, phước sương
  const room = joinTemple(t.id, {
    onPresence: (n) => (onlineEl.textContent = fmt(Math.max(1, n))),
    onOffering: (kind, mine) => {
      if (mine) return;
      toast(`Một Phật tử vừa ${OFFER_TEXT[kind]}`);
      if (kind === 'incense') {
        scene.lightIncense();
        bump(incenseEl);
      }
      if (kind === 'bell') scene.ringBell();
    },
    onPrayer: (p) => prayerPanel.prepend(p),
    onDonation: (amount, mine) => {
      if (mine) return;
      scene.dropCoin();
      bump(donateEl, amount);
    },
    onPeer: (id, _name, a) => scene.addPeer(id, a),
    onPeerLeave: (id) => scene.removePeer(id),
    onPeerMove: (id, st) => scene.movePeer(id, st),
  }, myLook);
  scene.onPlayerMove = (st) => room.move(st);

  return () => {
    room.leave();
    chant.stop();
    music.stop();
    offSound();
    offBal();
    removeEventListener('keydown', onKeyDown);
    removeEventListener('keyup', onKeyUp);
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointerup', onUp);
    document.querySelectorAll('.modal-bg').forEach((m) => m.remove());
    scene.dispose();
    s.engine.dispose();
    document.title = 'Đi Chùa Online';
  };
};

function buildPrayerPanel(templeId: string) {
  const list = h('ul', { class: 'prayers__list' });
  const text = h('textarea', { maxlength: 280, rows: 3, placeholder: 'Con xin nguyện…', 'aria-label': 'Lời nguyện' });
  const canPublic = config().publicPrayers;
  const pub = h('input', { type: 'checkbox', checked: canPublic });
  const count = h('small', { class: 'muted' }, '0/280');
  text.addEventListener('input', () => (count.textContent = `${text.value.length}/280`));
  const form = h('form', { class: 'stack' },
    text,
    h('div', { class: 'row row--between' }, canPublic ? h('label', { class: 'check' }, pub, ' Công khai') : h('small', { class: 'muted' }, 'Riêng tư — chỉ mình bạn xem lại được'), count),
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
