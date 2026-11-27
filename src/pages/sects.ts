import { countTemples, getSects } from '../lib/api';
import { h, icon } from '../ui/dom';
import type { Page } from '../router';

/** Hình bóng kiến trúc đặc trưng từng tông (SVG tĩnh, vài trăm byte mỗi hình). */
const ART: Record<string, string> = {
  'bac-tong': `<path d="M20 92h160v6H20z"/><path d="M40 92V64h120v28"/><path d="M14 66c20-2 40-12 52-24h68c12 12 32 22 52 24-10 2-14-4-14-4H28s-4 6-14 4z"/><path d="M54 44c14-2 26-10 32-18h28c6 8 18 16 32 18-6 2-10-2-10-2H64s-4 4-10 2z"/><circle cx="100" cy="20" r="5"/><path d="M80 24c6-4 10-2 14 0M120 24c-6-4-10-2-14 0"/><path d="M90 92V74h20v18"/>`,
  'nam-tong': `<path d="M30 92h140v6H30z"/><path d="M50 92V60h100v32"/><path d="M36 62l30-26h68l30 26z"/><path d="M58 40l22-20h40l22 20z"/><path d="M100 6l-6 14h12z"/><path d="M36 62l-6-14M164 62l6-14M58 40l-5-12M142 40l5-12"/><path d="M90 92V70h20v22"/>`,
  'khat-si': `<path d="M26 92h148v6H26z"/><path d="M46 92V62h108v30"/><path d="M30 64c18-2 34-10 44-22h52c10 12 26 20 44 22z"/><path d="M66 42c10-2 18-8 24-16h20c6 8 14 14 24 16z"/><path d="M88 26c0-8 24-8 24 0z"/><path d="M100 10v6"/><path d="M92 92V72h16v20"/>`,
  'truc-lam': `<path d="M26 92h148v6H26z"/><path d="M44 92V66h112v26"/><path d="M22 68c18-2 34-10 46-20h64c12 10 28 18 46 20z"/><path d="M62 48c10-1 20-6 26-12h24c6 6 16 11 26 12z"/><path d="M98 30h4v6h-4z"/><path d="M8 98V40M14 98V34M184 98V44M190 98V36"/><path d="M90 92V74h20v18"/>`,
  'kim-cang': `<path d="M18 92h164v6H18z"/><path d="M34 92l6-50h120l6 50z"/><path d="M38 46h124v8H38z"/><path d="M72 42V30h56v12"/><path d="M64 32l12-10h48l12 10z"/><path d="M100 10l-4 10h8z"/><path d="M60 64h10v12H60zM90 64h20v28H90zM130 64h10v12h-10z"/>`,
};

const sects: Page = async (el) => {
  el.classList.add('page-paper');
  const wrap = h('section', { class: 'sects' },
    h('header', { class: 'sects__head' },
      h('p', { class: 'eyebrow' }, 'Bước 1'),
      h('h1', null, 'Chọn tông phái'),
      h('p', { class: 'muted' }, 'Mỗi tông có lối kiến trúc riêng. Chọn một tông để xem bản đồ các ngôi chùa.'),
    ),
  );
  const grid = h('div', { class: 'sects__grid' }, ...Array.from({ length: 5 }, () => h('div', { class: 'sect sect--skeleton' })));
  wrap.append(grid);
  el.append(wrap);

  const [list, counts] = await Promise.all([getSects(), countTemples().catch(() => ({} as Record<string, number>))]);
  grid.replaceChildren(
    ...list.map((s) => {
      const art = h('div', { class: 'sect__art', 'aria-hidden': 'true' });
      art.innerHTML = `<svg viewBox="0 0 200 100" fill="currentColor">${ART[s.style] ?? ART['bac-tong']}</svg>`;
      return h('a', { class: `sect sect--${s.style}`, href: `#/tong/${s.id}` },
        art,
        h('div', { class: 'sect__body' },
          h('h2', null, s.name),
          h('p', { class: 'sect__short' }, s.short_desc),
          h('p', { class: 'sect__desc' }, s.description),
          h('span', { class: 'sect__count' }, icon('map'), ` ${counts[s.id] ?? 0} ngôi chùa`),
        ),
      );
    }),
  );
};

export default sects;
