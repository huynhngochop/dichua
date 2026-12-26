import { isDemo, supabase } from './supabase';
import type { AppUser } from '../types';

const DEMO_KEY = 'dichua:demo-user';
let current: AppUser | null = null;
const listeners = new Set<(u: AppUser | null) => void>();

function emit(u: AppUser | null): void {
  current = u;
  listeners.forEach((l) => l(u));
}

/** Gọi 1 lần khi khởi động app. */
export async function initAuth(): Promise<AppUser | null> {
  if (isDemo) {
    const raw = localStorage.getItem(DEMO_KEY);
    current = raw ? (JSON.parse(raw) as AppUser) : null;
    return current;
  }
  const { data } = await supabase!.auth.getSession();
  current = toUser(data.session?.user);
  if (current) ensureMember(current.id);
  supabase!.auth.onAuthStateChange((_e, session) => {
    const u = toUser(session?.user);
    if (u) ensureMember(u.id);
    emit(u);
  });
  return current;
}

/**
 * Tài khoản Supabase dùng chung giữa các app của nam-core; người dùng Đi Chùa là người đã ghi danh
 * (core.app_users app_id = 'dichua' + hồ sơ Đi Chùa). Đăng ký mới từ app này tự ghi danh (metadata app);
 * người đã có tài khoản từ app khác hoặc đăng nhập Google được ghi danh ở lần mở đầu tiên.
 */
const APP_META = { app: 'dichua' } as const;
let joined: string | null = null;
function ensureMember(uid: string): void {
  if (joined === uid) return;
  joined = uid;
  void supabase!.rpc('register_member').then(({ error }) => {
    if (error) joined = null; // thử lại lần đăng nhập / mở app sau
  });
}

function toUser(u: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null | undefined): AppUser | null {
  if (!u) return null;
  const meta = u.user_metadata ?? {};
  const name = (meta.full_name as string) || (meta.name as string) || (u.email ? u.email.split('@')[0] : 'Phật tử');
  return { id: u.id, name, email: u.email };
}

export const getUser = () => current;

export function onAuth(cb: (u: AppUser | null) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

const NEXT_KEY = 'dichua:after-login';

/** Redirect về URL gốc (không có #) để Supabase gắn ?code= đúng chỗ; trang đích lưu tạm. */
function redirectTo(next: string): string {
  localStorage.setItem(NEXT_KEY, next);
  return `${location.origin}${location.pathname}`;
}

/** Trang cần mở sau khi quay lại từ email / Google (chỉ dùng 1 lần). */
export function takeAfterLogin(): string | null {
  const v = localStorage.getItem(NEXT_KEY);
  if (v) localStorage.removeItem(NEXT_KEY);
  return v;
}

export async function signInWithEmail(email: string, next: string): Promise<void> {
  const { error } = await supabase!.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo(next), data: APP_META } });
  if (error) throw error;
}

export async function signInWithGoogle(next: string): Promise<void> {
  const { error } = await supabase!.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirectTo(next) } });
  if (error) throw error;
}

/** Gửi mã đăng nhập 6 số qua email (dùng cho app di động — không cần mở link). */
export async function sendEmailCode(email: string): Promise<void> {
  const { error } = await supabase!.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true, data: APP_META } });
  if (error) throw error;
}

/** Xác nhận mã email; thành công ⇒ có phiên đăng nhập (lưu trong storage của client). */
export async function verifyEmailCode(email: string, code: string): Promise<AppUser> {
  const { data, error } = await supabase!.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
  if (error) throw error;
  const u = toUser(data.user);
  if (!u) throw new Error('Mã không đúng hoặc đã hết hạn');
  emit(u);
  return u;
}

/** Đổi tên hiển thị (lời nguyện dùng tên này). */
export async function setDisplayName(name: string): Promise<void> {
  const clean = name.trim().slice(0, 40) || 'Phật tử';
  if (isDemo) {
    if (current) {
      current = { ...current, name: clean };
      localStorage.setItem(DEMO_KEY, JSON.stringify(current));
      emit(current);
    }
    return;
  }
  const { data, error } = await supabase!.auth.updateUser({ data: { full_name: clean } });
  if (error) throw error;
  emit(toUser(data.user));
}

export function signInDemo(name: string): void {
  const u: AppUser = { id: 'demo-' + Math.random().toString(36).slice(2, 10), name: name.trim() || 'Phật tử' };
  localStorage.setItem(DEMO_KEY, JSON.stringify(u));
  emit(u);
}

export async function signOut(): Promise<void> {
  if (isDemo) localStorage.removeItem(DEMO_KEY);
  else await supabase!.auth.signOut();
  emit(null);
}
