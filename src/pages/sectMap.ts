import * as THREE from 'three';
import { getSects, getTemplesBySect } from '../lib/api';
import { fmt, h, icon } from '../ui/dom';
import { navigate, type Page } from '../router';
import { SIZE_LABEL } from '../types';
import { createStage, nextFrame } from './stage';

const sectMap: Page = async (el, { id }) => {
  el.classList.add('page-stage');
  const [sects, temples] = await Promise.all([getSects(), getTemplesBySect(id)]);
  const sect = sects.find((s) => s.id === id);
  if (!sect) {
    navigate('/tong');
    return;
  }
  const s = await createStage(el, `Đang vẽ bản đồ ${sect.name}…`);
  if (!s) return;
  await nextFrame();
  const { createMapScene } = await import('../three/mapScene');
  const map = createMapScene(s.engine, sect.style, temples);

  // Nhãn tên chùa nổi trên cảnh 3D
  const labels = h('div', { class: 'labels' });
  const bySlug = new Map(temples.map((t) => [t.slug, t]));
  const labelEls = map.sites.map((site) => {
    const t = bySlug.get(site.slug)!;
    const l = h('a', { class: `maplabel maplabel--s${t.size}`, href: `#/chua/${t.slug}` }, h('b', null, t.name), h('small', null, `${SIZE_LABEL[t.size]} · ${t.province}`));
    l.addEventListener('mouseenter', () => map.highlight(t.slug));
    l.addEventListener('mouseleave', () => map.highlight(null));
    labels.append(l);
    return { el: l, site };
  });
  s.hud.append(labels);

  const v = new THREE.Vector3();
  s.engine.addUpdater(() => {
    const w = s.stage.clientWidth;
    const hh = s.stage.clientHeight;
    for (const { el: l, site } of labelEls) {
      v.copy(site.labelPos).project(s.engine.camera);
      const visible = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      l.style.opacity = visible ? '1' : '0';
      l.style.transform = `translate(-50%,-100%) translate(${((v.x + 1) / 2) * w}px,${((1 - v.y) / 2) * hh}px)`;
    }
  });

  // Hover / chạm trên canvas
  const canvas = s.engine.renderer.domElement;
  const ndc = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1] as const;
  };
  let down = { x: 0, y: 0 };
  const onMove = (e: PointerEvent) => {
    const slug = map.pick(...ndc(e));
    map.highlight(slug);
    canvas.style.cursor = slug ? 'pointer' : '';
  };
  const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY });
  const onUp = (e: PointerEvent) => {
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return; // đang kéo xoay, không phải bấm
    const slug = map.pick(...ndc(e));
    if (slug) void map.focus(slug).then(() => navigate(`/chua/${slug}`));
  };
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);

  // Danh sách bên cạnh
  const list = h('aside', { class: 'panel maplist' },
    h('a', { class: 'link-back', href: '#/tong' }, icon('back'), ' Các tông phái'),
    h('h1', null, sect.name),
    h('p', { class: 'muted' }, sect.short_desc),
    h('ul', null,
      ...[...temples].sort((a, b) => b.size - a.size || b.visit_count - a.visit_count).map((t) =>
        h('li', null,
          h('a', {
            href: `#/chua/${t.slug}`,
            onmouseenter: () => map.highlight(t.slug),
            onfocus: () => void map.focus(t.slug),
          },
            h('span', { class: `dot dot--s${t.size}` }),
            h('span', { class: 'maplist__name' }, t.name),
            h('small', null, `${SIZE_LABEL[t.size]} · ${fmt(t.visit_count)} lượt`),
          ),
        ),
      ),
    ),
    h('div', { class: 'legend' }, ...[3, 2, 1].map((n) => h('span', null, h('span', { class: `dot dot--s${n}` }), SIZE_LABEL[n]))),
  );
  s.hud.append(list);
  s.engine.start();
  s.ready();

  return () => {
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointerup', onUp);
    map.dispose();
    s.engine.dispose();
  };
};

export default sectMap;
