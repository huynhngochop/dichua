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
  supabase!.auth.onAuthStateChange((_e, session) => emit(toUser(session?.user)));
  return current;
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
  const { error } = await supabase!.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo(next) } });
  if (error) throw error;
}

export async function signInWithGoogle(next: string): Promise<void> {
  const { error } = await supabase!.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirectTo(next) } });
  if (error) throw error;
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
