import { getUser } from './lib/auth';

export type Cleanup = () => void;
export type Page = (el: HTMLElement, params: Record<string, string>) => Promise<Cleanup | void>;

interface Route {
  re: RegExp;
  keys: string[];
  auth: boolean;
  load: () => Promise<{ default: Page }>;
}

// Mỗi trang là 1 chunk riêng (lazy) ⇒ trang đăng nhập không phải tải three.js
const routes: Route[] = [
  route('/', false, () => import('./pages/home')),
  route('/dang-nhap', false, () => import('./pages/login')),
  route('/tong', true, () => import('./pages/sects')),
  route('/tong/:id', true, () => import('./pages/sectMap')),
  route('/chua/:slug', true, () => import('./pages/temple')),
];

function route(path: string, auth: boolean, load: Route['load']): Route {
  const keys: string[] = [];
  const re = new RegExp('^' + path.replace(/:(\w+)/g, (_m, k) => (keys.push(k), '([^/]+)')) + '/?$');
  return { re, keys, auth, load };
}

export const navigate = (path: string) => {
  location.hash = '#' + path;
};
export const currentPath = () => location.hash.slice(1).split('?')[0] || '/';

let cleanup: Cleanup | void;
let token = 0;

export async function render(outlet: HTMLElement): Promise<void> {
  const my = ++token;
  const path = currentPath();
  const r = routes.find((x) => x.re.test(path));
  if (!r) return navigate('/');
  if (r.auth && !getUser()) return navigate('/dang-nhap?next=' + encodeURIComponent(path));
  const m = path.match(r.re)!;
  const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
  const mod = await r.load();
  if (my !== token) return; // người dùng đã chuyển trang khác trong lúc tải
  if (cleanup) cleanup();
  cleanup = undefined;
  outlet.replaceChildren();
  outlet.className = 'outlet'; // xoá class của trang trước (page-paper, page-stage…)
  outlet.scrollTop = 0;
  document.body.dataset.page = path.split('/')[1] || 'home';
  const c = await mod.default(outlet, params);
  if (my !== token) {
    c?.(); // trang này đã bị thay bởi lần điều hướng mới hơn
    return;
  }
  cleanup = c;
}

export function queryParam(name: string): string | null {
  const q = location.hash.split('?')[1];
  return q ? new URLSearchParams(q).get(name) : null;
}
