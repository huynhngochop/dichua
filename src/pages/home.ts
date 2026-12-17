import { getTopTemple } from '../lib/api';
import { getUser } from '../lib/auth';
import { bell } from '../lib/audio';
import { fmt, h, icon } from '../ui/dom';
import { SIZE_LABEL } from '../types';
import { createStage, nextFrame } from './stage';
import type { Page } from '../router';

const home: Page = async (el) => {
  el.classList.add('page-home');
  const s = await createStage(el, 'Đang thắp đèn chánh điện…');
  const top = await getTopTemple().catch(() => null);
  if (!s) return;
  if (!top) {
    s.ready();
    s.hud.append(h('div', { class: 'panel hero' }, h('h1', null, 'Đi Chùa Online'), h('p', null, 'Chưa có dữ liệu chùa. Hãy chạy supabase/seed.sql.')));
    return () => s.engine.dispose();
  }
  const { temple, sect } = top;
  await nextFrame();
  const { createTempleScene } = await import('../three/templeScene');
  const scene = await createTempleScene(s.engine, { ...temple, style: sect.style }, 'inside');

  // Camera đung đưa nhẹ như người đứng ngắm (không tự xoay qua tượng)
  const c = s.engine.controls;
  const base = s.engine.camera.position.clone();
  const target = c.target.clone();
  let idle = 0;
  c.addEventListener('start', () => (idle = -1));
  c.addEventListener('end', () => {
    idle = 0;
    base.copy(s.engine.camera.position); // đung đưa quanh vị trí mới, không giật về chỗ cũ
    target.copy(c.target);
  });
  s.engine.addUpdater((t, dt) => {
    if (idle < 0) return;
    idle += dt;
    if (idle < 4) return;
    const k = Math.min(1, (idle - 4) / 3);
    const a = Math.sin(t * 0.12) * 0.3 * k; // lệch trái/phải tối đa ~17°
    const ox = base.x - target.x;
    const oz = base.z - target.z;
    s.engine.camera.position.set(
      target.x + ox * Math.cos(a) + oz * Math.sin(a),
      base.y + Math.sin(t * 0.2) * 0.1 * k,
      target.z - ox * Math.sin(a) + oz * Math.cos(a),
    );
    c.target.copy(target);
  });
  s.engine.start();
  s.ready();

  const user = getUser();
  s.hud.append(
    h('section', { class: 'panel hero' },
      h('p', { class: 'eyebrow' }, 'Chánh điện đông khách viếng nhất'),
      h('h1', null, temple.name),
      h('p', { class: 'muted' }, `${sect.name} · ${temple.province} · ${SIZE_LABEL[temple.size]}`),
      h('p', { class: 'stat' }, icon('people'), ` ${fmt(temple.visit_count)} lượt viếng`),
      h('p', null, temple.description),
      h('div', { class: 'row' },
        user
          ? h('a', { class: 'btn btn--gold', href: `#/chua/${temple.slug}` }, icon('incense'), ' Vào viếng chùa')
          : h('a', { class: 'btn btn--gold', href: `#/dang-nhap?next=${encodeURIComponent('/tong')}` }, icon('lotus'), ' Đăng nhập để vãn cảnh'),
        h('a', { class: 'btn btn--ghost', href: '#/tong' }, icon('map'), ' Chọn tông phái'),
        h('button', { class: 'btn btn--ghost', onclick: () => { scene.ringBell(); bell(); } }, icon('bell'), ' Thỉnh chuông'),
      ),
    ),
  );

  return () => {
    scene.dispose();
    s.engine.dispose();
  };
};

export default home;
