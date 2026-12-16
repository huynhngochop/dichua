import { isDemo, supabase } from './supabase';
import { CATALOG, DAILY_GIFT, RETIRED, WELCOME_GIFT, byId, type CatalogItem } from '../data/catalog';
import { DEFAULT_AVATAR, sanitizeAvatar, type Avatar } from '../sim/avatar';
import { DAILY_LIMIT, STREAK_GRACE_DAYS, questById, streakBonus, weekStart, weeklyById, type QuestId, type WeeklyId } from '../data/quests';
import { noteQuestClaimed, weekLog } from './progress';
import { config } from './config';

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
interface Demo {
  balance: number;
  lastDaily: string | null;
  inv: Inventory;
  avatar: Avatar | null;
  donated: Record<string, number>;
  /** Nhiệm vụ đã nhận thưởng: ngày → danh sách. */
  quests?: { day: string; ids: QuestId[] };
  streak?: { current: number; best: number; last: string | null };
  weekly?: { week: string; ids: WeeklyId[] };
  ads?: { day: string; n: number };
}
export const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
function load(): Demo | null {
  try {
    const raw = localStorage.getItem(KEY);
    const d = raw ? (JSON.parse(raw) as Demo) : null;
    if (d) refundRetired(d);
    return d;
  } catch {
    return null;
  }
}
/** Vật phẩm ngừng bán (vàng mã) còn trong túi ⇒ hoàn Liên Hoa theo giá cũ, một lần. */
function refundRetired(d: Demo): void {
  let back = 0;
  for (const [id, price] of Object.entries(RETIRED)) {
    const n = d.inv[id] ?? 0;
    if (n > 0) back += n * price;
    delete d.inv[id];
  }
  if (back > 0) {
    d.balance += back;
    localStorage.setItem(KEY, JSON.stringify(d));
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

export interface QuestResult {
  balance: number;
  reward: number;
  bonus: number;
  streak: number;
  best: number;
}

/** Số ngày giữa hai ngày YYYY-MM-DD. */
const gapDays = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
/** Chuỗi còn sống nếu lần cuối cách hôm nay ≤ STREAK_GRACE_DAYS ngày (lỡ 1 ngày vẫn giữ). */
const alive = (last: string | null | undefined, day: string) => !!last && gapDays(last, day) <= STREAK_GRACE_DAYS;

/**
 * Nhận thưởng nhiệm vụ. Có Supabase ⇒ RPC claim_quest (server kiểm tra đã làm thật, 1 lần/ngày, tính chuỗi ngày).
 * Demo ⇒ cùng luật, lưu cục bộ.
 */
export async function claimQuest(id: QuestId): Promise<QuestResult> {
  if (isDemo) {
    const q = questById.get(id) ?? demoErr('Nhiệm vụ không tồn tại');
    const d = load() ?? { balance: 0, lastDaily: null, inv: {}, avatar: null, donated: {} };
    const day = today();
    if (d.quests?.day !== day) d.quests = { day, ids: [] };
    if (d.quests.ids.includes(id)) demoErr('Bạn đã nhận thưởng nhiệm vụ này hôm nay');
    if (d.quests.ids.length >= DAILY_LIMIT) demoErr(`Mỗi ngày nhận tối đa ${DAILY_LIMIT} nhiệm vụ`);
    d.quests.ids.push(id);
    const st = d.streak ?? { current: 0, best: 0, last: null };
    let bonus = 0;
    if (st.last !== day) {
      st.current = alive(st.last, day) ? st.current + 1 : 1;
      st.best = Math.max(st.best, st.current);
      st.last = day;
      bonus = streakBonus(st.current);
    }
    d.streak = st;
    d.balance += q.reward + bonus;
    save(d);
    emit(d.balance);
    noteQuestClaimed(id);
    return { balance: d.balance, reward: q.reward, bonus, streak: st.current, best: st.best };
  }
  const { data, error } = await supabase!.rpc('claim_quest', { p_quest: id });
  if (error) throw error;
  const r = data as QuestResult;
  noteQuestClaimed(id);
  emit(Number(r.balance));
  return { balance: Number(r.balance), reward: Number(r.reward), bonus: Number(r.bonus), streak: Number(r.streak), best: Number(r.best) };
}

/** Nhiệm vụ đã nhận hôm nay + chuỗi ngày hiện tại. */
export async function getQuestState(): Promise<{ claimed: QuestId[]; streak: number; best: number }> {
  const day = today();
  if (isDemo) {
    const d = load();
    const st = d?.streak;
    return { claimed: d?.quests?.day === day ? d.quests.ids : [], streak: st && alive(st.last, day) ? st.current : 0, best: st?.best ?? 0 };
  }
  const [c, s] = await Promise.all([
    supabase!.from('quest_claims').select('quest').eq('day', day),
    supabase!.from('streaks').select('current,best,last_day').maybeSingle(),
  ]);
  const row = s.data as { current: number; best: number; last_day: string | null } | null;
  return { claimed: ((c.data ?? []) as { quest: QuestId }[]).map((r) => r.quest), streak: row && alive(row.last_day, day) ? row.current : 0, best: row?.best ?? 0 };
}

// ───── Nhiệm vụ tuần ─────

export interface WeeklyState {
  week: string;
  claimed: WeeklyId[];
  /** Tiến độ hiện tại theo nhiệm vụ. */
  progress: Record<WeeklyId, number>;
}

/** Tiến độ tuần: có máy chủ ⇒ RPC weekly_progress (đếm trong dữ liệu thật), demo ⇒ sổ tuần trên máy. */
export async function getWeeklyState(): Promise<WeeklyState> {
  const wk = weekStart(today());
  if (isDemo) {
    const w = weekLog();
    const d = load();
    return {
      week: wk,
      claimed: d?.weekly?.week === wk ? d.weekly.ids : [],
      progress: { 'w-temples': w.temples.length, 'w-days': w.questDays.length, 'w-meditate': w.meditateDays.length },
    };
  }
  const { data, error } = await supabase!.rpc('weekly_progress');
  if (error) throw error;
  const r = data as { week: string; claimed: WeeklyId[] | null; progress: Record<WeeklyId, number> };
  return { week: r.week, claimed: r.claimed ?? [], progress: r.progress };
}

export async function claimWeekly(id: WeeklyId): Promise<{ balance: number; reward: number }> {
  const q = weeklyById.get(id);
  if (!q) throw new Error('Nhiệm vụ không tồn tại');
  if (isDemo) {
    const st = await getWeeklyState();
    if (st.claimed.includes(id)) demoErr('Bạn đã nhận thưởng nhiệm vụ tuần này');
    if ((st.progress[id] ?? 0) < q.goal) demoErr('Chưa hoàn thành nhiệm vụ tuần');
    const d = load() ?? demoErr('Hãy nhận quà Liên Hoa trước');
    if (d.weekly?.week !== st.week) d.weekly = { week: st.week, ids: [] };
    d.weekly.ids.push(id);
    d.balance += q.reward;
    save(d);
    emit(d.balance);
    return { balance: d.balance, reward: q.reward };
  }
  const { data, error } = await supabase!.rpc('claim_weekly', { p_quest: id });
  if (error) throw error;
  const r = data as { balance: number; reward: number };
  emit(Number(r.balance));
  return { balance: Number(r.balance), reward: Number(r.reward) };
}

// ───── Quảng cáo có thưởng ─────

/** Điểm Liên Hoa cho mỗi lần xem hết quảng cáo có thưởng (SQL claim_ad_reward giống hệt). */
export const AD_REWARD = 10;

/** Số lần còn được xem hôm nay. */
export async function adRewardsLeft(): Promise<number> {
  const limit = config().rewardedPerDay;
  if (isDemo) {
    const d = load();
    return Math.max(0, limit - (d?.ads?.day === today() ? d.ads.n : 0));
  }
  const { data } = await supabase!.from('ad_rewards').select('n').eq('day', today()).maybeSingle();
  return Math.max(0, limit - Number((data as { n: number } | null)?.n ?? 0));
}

/** Gọi sau khi SDK báo đã xem xong quảng cáo. Server giới hạn số lần mỗi ngày. */
export async function claimAdReward(): Promise<{ balance: number; left: number }> {
  if (isDemo) {
    const d = load() ?? demoErr('Hãy nhận quà Liên Hoa trước');
    if (d.ads?.day !== today()) d.ads = { day: today(), n: 0 };
    if (d.ads.n >= config().rewardedPerDay) demoErr('Hôm nay đã nhận đủ quà xem quảng cáo');
    d.ads.n++;
    d.balance += AD_REWARD;
    save(d);
    emit(d.balance);
    return { balance: d.balance, left: config().rewardedPerDay - d.ads.n };
  }
  const { data, error } = await supabase!.rpc('claim_ad_reward');
  if (error) throw error;
  const r = data as { balance: number; left: number };
  emit(Number(r.balance));
  return { balance: Number(r.balance), left: Number(r.left) };
}

/** Số dư hiện tại (không nhận quà). */
export async function getBalance(): Promise<number> {
  if (isDemo) return load()?.balance ?? 0;
  const { data } = await supabase!.from('wallets').select('balance').maybeSingle();
  return Number((data as { balance: number } | null)?.balance ?? 0);
}
