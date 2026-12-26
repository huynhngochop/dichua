import './styles.css';
import { getUser, initAuth, onAuth, signOut, takeAfterLogin } from './lib/auth';
import { createClient } from '@supabase/supabase-js';
import { isDemo, setSupabase, DB_SCHEMA } from './lib/supabase';
import { navigate, render } from './router';
import { h, icon } from './ui/dom';
import { setSound, soundOn } from './lib/audio';
import { setGlbUrls } from './three/glbConfig';

const sbUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const sbKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
if (sbUrl && sbKey) {
  setSupabase(
    createClient(sbUrl, sbKey, {
      db: { schema: DB_SCHEMA },
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
      realtime: { params: { eventsPerSecond: 5 } },
    }),
  );
}
setGlbUrls({ male: import.meta.env.VITE_AVATAR_MALE_GLB as string | undefined, female: import.meta.env.VITE_AVATAR_FEMALE_GLB as string | undefined });

const app = document.getElementById('app')!;
const header = h('header', { class: 'topbar' });
const outlet = h('main', { class: 'outlet' });
app.replaceChildren(header, outlet);

function drawHeader(): void {
  const u = getUser();
  const soundBtn = h('button', { class: 'iconbtn', 'aria-label': 'Bật/tắt âm thanh', title: 'Âm thanh' }, icon(soundOn() ? 'sound' : 'mute'));
  soundBtn.addEventListener('click', () => {
    setSound(!soundOn());
    drawHeader();
  });
  header.replaceChildren(
    h('a', { class: 'brand', href: '#/' }, icon('lotus', 'ic ic--brand'), h('span', null, 'Đi Chùa'), isDemo ? h('em', { class: 'badge' }, 'demo') : null),
    h('nav', { class: 'nav' },
      h('a', { href: '#/' }, 'Trang chủ'),
      h('a', { href: '#/tong' }, 'Tông phái'),
      soundBtn,
      u
        ? h('button', { class: 'btn btn--ghost btn--sm', onclick: () => void signOut().then(() => navigate('/')) }, `${u.name} · Đăng xuất`)
        : h('a', { class: 'btn btn--gold btn--sm', href: '#/dang-nhap' }, 'Đăng nhập'),
    ),
  );
}

async function boot(): Promise<void> {
  await initAuth();
  const next = getUser() && takeAfterLogin();
  if (next) location.hash = '#' + next;
  drawHeader();
  onAuth(() => {
    drawHeader();
    const n = getUser() && takeAfterLogin();
    if (n) navigate(n);
  });
  window.addEventListener('hashchange', () => void render(outlet));
  await render(outlet);
}

void boot();
