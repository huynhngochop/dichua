import { isDemo, supabase } from './supabase';
import { getUser } from './auth';
import { config } from './config';
import { DEMO_SECTS, DEMO_TEMPLES } from '../data/demo';
import type { OfferingKind, Prayer, Sect, Temple } from '../types';

const TEMPLE_COLS = 'id,sect_id,slug,name,province,description,size,map_x,map_y,style_overrides,visit_count,donation_total';

// Cache trong phiên: tông và danh sách chùa ít thay đổi ⇒ không gọi lại mạng khi chuyển trang
const cache = new Map<string, Promise<unknown>>();
function once<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (!cache.has(key)) cache.set(key, fn().catch((e) => { cache.delete(key); throw e; }));
  return cache.get(key) as Promise<T>;
}

// ───── Demo store (localStorage) ─────
const demoKey = 'dichua:demo-store';
interface DemoStore { visits: Record<string, number>; prayers: Prayer[]; offerings: Record<string, number> }
function demo(): DemoStore {
  try {
    return { visits: {}, prayers: [], offerings: {}, ...JSON.parse(localStorage.getItem(demoKey) ?? '{}') };
  } catch {
    return { visits: {}, prayers: [], offerings: {} };
  }
}
function saveDemo(s: DemoStore): void {
  localStorage.setItem(demoKey, JSON.stringify(s));
}
function demoTemple(t: Temple): Temple {
  return { ...t, visit_count: t.visit_count + (demo().visits[t.id] ?? 0) };
}

// ───── Đọc ─────

export function getSects(): Promise<Sect[]> {
  return once('sects', async () => {
    if (isDemo) return DEMO_SECTS;
    const { data, error } = await supabase!.from('sects').select('*').order('sort_order');
    if (error) throw error;
    return data as Sect[];
  });
}

export function getTemplesBySect(sectId: string): Promise<Temple[]> {
  return once('temples:' + sectId, async () => {
    if (isDemo) return DEMO_TEMPLES.filter((t) => t.sect_id === sectId).map(demoTemple);
    const { data, error } = await supabase!.from('temples').select(TEMPLE_COLS).eq('sect_id', sectId).order('visit_count', { ascending: false });
    if (error) throw error;
    return data as Temple[];
  });
}

export async function getTemple(slug: string): Promise<{ temple: Temple; sect: Sect } | null> {
  const sects = await getSects();
  let temple: Temple | undefined;
  if (isDemo) {
    const t = DEMO_TEMPLES.find((x) => x.slug === slug);
    temple = t && demoTemple(t);
  } else {
    const { data, error } = await supabase!.from('temples').select(TEMPLE_COLS).eq('slug', slug).maybeSingle();
    if (error) throw error;
    temple = (data as Temple) ?? undefined;
  }
  const sect = temple && sects.find((s) => s.id === temple!.sect_id);
  return temple && sect ? { temple, sect } : null;
}

/** Chùa có lượt khách đông nhất — hiển thị chánh điện ở trang chủ. */
export async function getTopTemple(): Promise<{ temple: Temple; sect: Sect } | null> {
  const sects = await getSects();
  let temple: Temple | undefined;
  if (isDemo) {
    temple = DEMO_TEMPLES.map(demoTemple).sort((a, b) => b.visit_count - a.visit_count)[0];
  } else {
    const { data, error } = await supabase!.from('temples').select(TEMPLE_COLS).order('visit_count', { ascending: false }).limit(1).maybeSingle();
    if (error) throw error;
    temple = (data as Temple) ?? undefined;
  }
  const sect = temple && sects.find((s) => s.id === temple!.sect_id);
  return temple && sect ? { temple, sect } : null;
}

export async function countTemples(): Promise<Record<string, number>> {
  if (isDemo) return DEMO_TEMPLES.reduce<Record<string, number>>((m, t) => ((m[t.sect_id] = (m[t.sect_id] ?? 0) + 1), m), {});
  return once('counts', async () => {
    const { data, error } = await supabase!.from('temples').select('sect_id');
    if (error) throw error;
    return (data as { sect_id: string }[]).reduce<Record<string, number>>((m, t) => ((m[t.sect_id] = (m[t.sect_id] ?? 0) + 1), m), {});
  });
}

// ───── Ghi ─────

export async function recordVisit(temple: Temple): Promise<number> {
  if (isDemo) {
    const s = demo();
    s.visits[temple.id] = (s.visits[temple.id] ?? 0) + 1;
    saveDemo(s);
    return temple.visit_count + 1;
  }
  const { data, error } = await supabase!.rpc('record_visit', { p_temple_id: temple.id });
  if (error) throw error;
  return Number(data ?? temple.visit_count);
}

export async function offer(templeId: string, kind: OfferingKind): Promise<void> {
  if (isDemo) {
    const s = demo();
    s.offerings[kind] = (s.offerings[kind] ?? 0) + 1;
    saveDemo(s);
    return;
  }
  const { error } = await supabase!.from('offerings').insert({ temple_id: templeId, kind });
  if (error) throw error;
}

/**
 * Lời nguyện để hiển thị. Cờ `publicPrayers` tắt (mặc định) ⇒ chỉ lời nguyện của chính mình
 * (không cho người lạ đọc ⇒ không thành tương tác nhiều người qua máy chủ; xem src/lib/config.ts).
 */
export async function getPrayers(templeId: string, limit = 30): Promise<Prayer[]> {
  const pub = config().publicPrayers;
  if (isDemo) return demo().prayers.filter((p) => p.temple_id === templeId).slice(0, limit);
  const me = getUser();
  if (!pub && !me) return [];
  let q = supabase!.from('prayers').select('id,temple_id,display_name,content,created_at').eq('temple_id', templeId);
  q = pub ? q.eq('is_public', true) : q.eq('user_id', me!.id);
  const { data, error } = await q
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data as Prayer[];
}

export async function addPrayer(templeId: string, content: string, isPublic: boolean): Promise<Prayer> {
  if (!config().publicPrayers) isPublic = false;
  const name = (getUser()?.name ?? 'Phật tử').slice(0, 40);
  const text = content.trim().slice(0, 280);
  if (isDemo) {
    const p: Prayer = { id: Date.now(), temple_id: templeId, display_name: name, content: text, created_at: new Date().toISOString() };
    const s = demo();
    s.prayers.unshift(p); // demo: chỉ lưu trên máy này
    s.prayers = s.prayers.slice(0, 200);
    saveDemo(s);
    return p;
  }
  const { data, error } = await supabase!
    .from('prayers')
    .insert({ temple_id: templeId, content: text, display_name: name, is_public: isPublic })
    .select('id,temple_id,display_name,content,created_at')
    .single();
  if (error) throw error;
  return data as Prayer;
}

export async function templeStats(templeId: string): Promise<{ visits: number; incense_today: number; offerings_today: number } | null> {
  if (isDemo) return null;
  const { data, error } = await supabase!.rpc('temple_stats', { p_temple_id: templeId });
  if (error) return null;
  const r = (data as { visits: number; incense_today: number; offerings_today: number }[])[0];
  return r ? { visits: Number(r.visits), incense_today: Number(r.incense_today), offerings_today: Number(r.offerings_today) } : null;
}

// ───── Realtime: người đang viếng (nhân vật + vị trí), lễ vật, lời nguyện, phước sương ─────

export interface PeerState {
  x: number;
  z: number;
  yaw: number;
  pose: string;
}

export interface LiveHandlers {
  onPresence(count: number): void;
  onOffering(kind: OfferingKind, mine: boolean): void;
  onPrayer(p: Prayer): void;
  onDonation?(amount: number, mine: boolean): void;
  /** Người chơi khác vào / đổi nhân vật. */
  onPeer?(id: string, name: string, avatar: unknown): void;
  onPeerLeave?(id: string): void;
  onPeerMove?(id: string, s: PeerState): void;
}

export interface LiveRoom {
  leave(): void;
  /** Gửi vị trí của mình (tự giới hạn ~4 lần/giây). */
  move(s: PeerState): void;
  setAvatar(avatar: unknown): void;
}

export function joinTemple(templeId: string, h: LiveHandlers, avatar: unknown = null): LiveRoom {
  // Thấy người chơi thật khác = tương tác nhiều người qua máy chủ (game G1, cần giấy phép) ⇒ tắt theo cờ từ xa
  if (isDemo || !config().livePeers) {
    h.onPresence(1);
    return { leave: () => {}, move: () => {}, setAvatar: () => {} };
  }
  const me = getUser();
  // app di động (Hermes) không có crypto.randomUUID ⇒ khoá ngẫu nhiên đủ dùng cho presence
  const myKey = me?.id ?? 'guest-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  let look = avatar;
  const ch = supabase!.channel('temple:' + templeId, { config: { presence: { key: myKey }, broadcast: { self: false } } });
  const known = new Set<string>();
  ch.on('presence', { event: 'sync' }, () => {
    const state = ch.presenceState() as Record<string, { name?: string; avatar?: unknown }[]>;
    h.onPresence(Object.keys(state).length);
    const now = new Set<string>();
    for (const [id, metas] of Object.entries(state)) {
      if (id === myKey) continue;
      now.add(id);
      const m = metas[metas.length - 1] ?? {};
      h.onPeer?.(id, String(m.name ?? 'Phật tử').slice(0, 40), m.avatar);
    }
    for (const id of known) if (!now.has(id)) h.onPeerLeave?.(id);
    known.clear();
    now.forEach((id) => known.add(id));
  })
    .on('broadcast', { event: 'move' }, ({ payload }: { payload: unknown }) => {
      const p = payload as { id?: string } & Partial<PeerState>;
      if (!p.id || p.id === myKey || typeof p.x !== 'number' || typeof p.z !== 'number') return;
      h.onPeerMove?.(p.id, { x: p.x, z: p.z, yaw: Number(p.yaw) || 0, pose: String(p.pose ?? 'idle') });
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'offerings', filter: `temple_id=eq.${templeId}` }, (p) => {
      const row = p.new as { kind: OfferingKind; user_id: string };
      h.onOffering(row.kind, row.user_id === me?.id);
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'prayers', filter: `temple_id=eq.${templeId}` }, (p) => {
      const row = p.new as Prayer & { is_public: boolean; user_id: string };
      if (row.is_public && row.user_id !== me?.id) h.onPrayer(row);
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'donations', filter: `temple_id=eq.${templeId}` }, (p) => {
      const row = p.new as { amount: number; user_id: string };
      h.onDonation?.(row.amount, row.user_id === me?.id);
    })
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') void ch.track({ name: me?.name ?? 'Phật tử', avatar: look });
    });

  let last = 0;
  let pending: PeerState | null = null;
  let timer: ReturnType<typeof setTimeout> | 0 = 0;
  const flush = () => {
    timer = 0;
    if (!pending) return;
    last = performance.now();
    void ch.send({ type: 'broadcast', event: 'move', payload: { id: myKey, ...pending } });
    pending = null;
  };
  return {
    leave: () => {
      if (timer) clearTimeout(timer);
      void supabase!.removeChannel(ch);
    },
    move: (st) => {
      pending = { x: +st.x.toFixed(2), z: +st.z.toFixed(2), yaw: +st.yaw.toFixed(2), pose: st.pose };
      const wait = 250 - (performance.now() - last);
      if (wait <= 0) flush();
      else if (!timer) timer = setTimeout(flush, wait);
    },
    setAvatar: (a) => {
      look = a;
      void ch.track({ name: me?.name ?? 'Phật tử', avatar: a });
    },
  };
}
