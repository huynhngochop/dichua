import { isDemo, supabase } from './supabase';
import { CATALOG, DAILY_GIFT, WELCOME_GIFT, byId, type CatalogItem } from '../data/catalog';
import { DEFAULT_AVATAR, sanitizeAvatar, type Avatar } from '../sim/avatar';

/**
 * Ví Liên Hoa, cửa hàng, túi đồ, nhân vật, phước sương.
 * Có Supabase ⇒ gọi RPC (server kiểm tra số dư & quyền sở hữu). Chế độ demo ⇒ localStorage.
 */
export interface Wallet {
  balance: number;
  /** Số điểm vừa được tặng ở lần gọi claimDaily này (0 nếu đã nhận hôm nay). */
  gift: number;
}
export type Inventory = Record<string, number>;

const listeners = new Set<(w: number) => void>();
export function onBalance(cb: (b: number) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
const emit = (b: number) => listeners.forEach((l) => l(b));

// ───── demo store ─────
const KEY = 'dichua:demo-wallet';
interface Demo { balance: number; lastDaily: string | null; inv: Inventory; avatar: Avatar | null; donated: Record<string, number> }
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
function load(): Demo | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Demo) : null;
  } catch {
    return null;
  }
}
const save = (d: Demo) => localStorage.setItem(KEY, JSON.stringify(d));
function demoErr(msg: string): never {
  throw new Error(msg);
}

/** Danh mục: lấy từ DB (giá do server quyết) nhưng dùng dữ liệu hiển thị (màu, kiểu dáng) của catalog. */
export async function getShop(): Promise<CatalogItem[]> {
  if (isDemo) return CATALOG;
  const { data, error } = await supabase!.from('shop_items').select('id,price,active').order('sort');
  if (error) return CATALOG;
  const price = new Map((data as { id: string; price: number }[]).map((r) => [r.id, r.price]));
  return CATALOG.filter((i) => price.has(i.id)).map((i) => ({ ...i, price: price.get(i.id)! }));
}

export async function claimDaily(): Promise<Wallet> {
  if (isDemo) {
    let d = load();
    let gift = 0;
    if (!d) {
      d = { balance: WELCOME_GIFT, lastDaily: null, inv: {}, avatar: null, donated: {} };
      gift += WELCOME_GIFT;
    }
    if (d.lastDaily !== today()) {
      d.balance += DAILY_GIFT;
      d.lastDaily = today();
      gift += DAILY_GIFT;
    }
    save(d);
    emit(d.balance);
    return { balance: d.balance, gift };
  }
  const { data, error } = await supabase!.rpc('claim_daily');
  if (error) throw error;
  const r = data as { balance: number; gift: number };
  emit(Number(r.balance));
  return { balance: Number(r.balance), gift: Number(r.gift) };
}

export async function getInventory(): Promise<Inventory> {
  if (isDemo) return load()?.inv ?? {};
  const { data, error } = await supabase!.from('inventory').select('item_id,qty').gt('qty', 0);
  if (error) throw error;
  return Object.fromEntries((data as { item_id: string; qty: number }[]).map((r) => [r.item_id, r.qty]));
}

export async function buy(itemId: string, qty = 1): Promise<{ balance: number; qty: number }> {
  if (isDemo) {
    const d = load() ?? demoErr('Hãy nhận quà Liên Hoa trước');
    const it = byId.get(itemId) ?? demoErr('Vật phẩm không tồn tại');
    const n = it.consumable ? Math.max(1, Math.min(20, qty)) : 1;
    if (!it.consumable && (it.free || (d.inv[itemId] ?? 0) > 0)) demoErr('Bạn đã có vật phẩm này');
    const cost = it.price * n;
    if (d.balance < cost) demoErr('Không đủ điểm Liên Hoa');
    d.balance -= cost;
    d.inv[itemId] = (d.inv[itemId] ?? 0) + n;
    save(d);
    emit(d.balance);
    return { balance: d.balance, qty: d.inv[itemId] };
  }
  const { data, error } = await supabase!.rpc('buy_item', { p_item: itemId, p_qty: qty });
  if (error) throw error;
  const r = data as { balance: number; qty: number };
  emit(Number(r.balance));
  return { balance: Number(r.balance), qty: Number(r.qty) };
}

/** Dâng 1 vật phẩm lên bàn thờ chùa; trả về số còn lại. */
export async function useItem(itemId: string, templeId: string): Promise<number> {
  if (isDemo) {
    const d = load() ?? demoErr('Bạn chưa có vật phẩm này');
    if (!d.inv[itemId]) demoErr('Bạn chưa có vật phẩm này');
    d.inv[itemId]--;
    save(d);
    return d.inv[itemId];
  }
  const { data, error } = await supabase!.rpc('use_item', { p_item: itemId, p_temple: templeId });
  if (error) throw error;
  return Number(data);
}

export async function donate(templeId: string, amount: number): Promise<{ balance: number; total: number }> {
  if (isDemo) {
    const d = load() ?? demoErr('Hãy nhận quà Liên Hoa trước');
    if (amount < 1 || amount > 10000) demoErr('Số điểm không hợp lệ');
    if (d.balance < amount) demoErr('Không đủ điểm Liên Hoa');
    d.balance -= amount;
    d.donated[templeId] = (d.donated[templeId] ?? 0) + amount;
    save(d);
    emit(d.balance);
    return { balance: d.balance, total: d.donated[templeId] };
  }
  const { data, error } = await supabase!.rpc('donate', { p_temple: templeId, p_amount: amount });
  if (error) throw error;
  const r = data as { balance: number; total: number };
  emit(Number(r.balance));
  return { balance: Number(r.balance), total: Number(r.total) };
}

export async function getAvatar(): Promise<Avatar> {
  if (isDemo) return sanitizeAvatar(load()?.avatar ?? DEFAULT_AVATAR);
  const { data } = await supabase!.from('avatars').select('data').maybeSingle();
  return sanitizeAvatar((data as { data: unknown } | null)?.data ?? DEFAULT_AVATAR);
}

export async function saveAvatar(a: Avatar): Promise<void> {
  const clean = sanitizeAvatar(a);
  if (isDemo) {
    const d = load() ?? { balance: 0, lastDaily: null, inv: {}, avatar: null, donated: {} };
    for (const id of [clean.outfit, clean.beads, clean.bracelet]) {
      if (id && !byId.get(id)?.free && !(d.inv[id] > 0)) demoErr('Bạn chưa sở hữu vật phẩm này');
    }
    d.avatar = clean;
    save(d);
    return;
  }
  const { error } = await supabase!.rpc('save_avatar', { p_data: clean });
  if (error) throw error;
}

/** Đồ người dùng được phép mặc/đeo (miễn phí + đã mua). */
export function owned(inv: Inventory, cat: CatalogItem['category']): CatalogItem[] {
  return CATALOG.filter((i) => i.category === cat && (i.free || (inv[i.id] ?? 0) > 0));
}
