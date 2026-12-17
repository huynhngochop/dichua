import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { IAP_MEMBER, IAP_REMOVE_ADS } from './env';
import { kv } from './storage';
import { track } from './telemetry';

/**
 * Mua trong app (Google Play / App Store) qua expo-iap:
 * - Gỡ quảng cáo (mua 1 lần, EXPO_PUBLIC_IAP_REMOVE_ADS).
 * - Hội viên Tịnh Tâm (gói tháng/năm, EXPO_PUBLIC_IAP_MEMBER): không quảng cáo + huy hiệu ủng hộ.
 * Chưa cấu hình mã sản phẩm hoặc cửa hàng không trả về sản phẩm ⇒ ẩn hết giao diện mua.
 *
 * Quyền lợi chỉ ở phía máy (ẩn quảng cáo, huy hiệu) nên tin kết quả từ cửa hàng là đủ; KHÔNG dùng
 * giao dịch này để cộng Liên Hoa (muốn vậy cần kiểm biên lai ở server).
 * Module native chỉ nạp khi có cấu hình ⇒ bản không bán gì không khởi tạo kết nối billing.
 */
export interface Entitlements {
  noAds: boolean;
  member: boolean;
}
export interface StoreProduct {
  id: string;
  kind: 'in-app' | 'subs';
  title: string;
  price: string;
  offerToken?: string;
}

const KEY = 'dichua:ent';
/** Bản 1.0 chỉ bán Gỡ quảng cáo; gói hội viên chưa có đủ quyền lợi đáng trả theo tháng ⇒ tắt (bật khi có). */
const MEMBERSHIP_ON = false;
const listeners = new Set<(e: Entitlements) => void>();
let ent: Entitlements = read();
let started: Promise<boolean> | null = null;
type Iap = typeof import('expo-iap');
let iap: Iap | null = null;

function read(): Entitlements {
  try {
    return { noAds: false, member: false, ...(JSON.parse(kv.getItem(KEY) ?? '{}') as Partial<Entitlements>) };
  } catch {
    return { noAds: false, member: false };
  }
}
function set(e: Entitlements): void {
  if (e.noAds === ent.noAds && e.member === ent.member) return;
  ent = e;
  kv.setItem(KEY, JSON.stringify(e));
  for (const l of listeners) l(e);
}

export const billingEnabled = () => !!(IAP_REMOVE_ADS || IAP_MEMBER) && Platform.OS !== 'web';
export const entitlements = () => ent;
/** Không hiện quảng cáo (đã mua gỡ quảng cáo hoặc là hội viên). */
export const adFree = () => ent.noAds || ent.member;

export function useEntitlements(): Entitlements {
  const [e, setE] = useState(ent);
  useEffect(() => {
    listeners.add(setE);
    return () => void listeners.delete(setE);
  }, []);
  return e;
}

const fromPurchases = (list: { productId: string; purchaseState: string }[]): Entitlements => {
  const owned = new Set(list.filter((p) => p.purchaseState === 'purchased').map((p) => p.productId));
  return { noAds: !!IAP_REMOVE_ADS && owned.has(IAP_REMOVE_ADS), member: !!IAP_MEMBER && owned.has(IAP_MEMBER) };
};

/** Mở kết nối cửa hàng, đọc lại giao dịch còn hiệu lực (khôi phục khi cài lại máy / hết hạn gói). */
export function startBilling(): Promise<boolean> {
  if (!billingEnabled()) return Promise.resolve(false);
  if (!started) {
    started = (async () => {
      try {
        iap = await import('expo-iap');
        await iap.initConnection();
        iap.purchaseUpdatedListener((p) => {
          if (p.purchaseState !== 'purchased') return;
          void iap!.finishTransaction({ purchase: p, isConsumable: false }).catch(() => {});
          set({ ...ent, noAds: ent.noAds || p.productId === IAP_REMOVE_ADS, member: ent.member || p.productId === IAP_MEMBER });
          track('iap_purchase', { id: p.productId });
        });
        await refreshEntitlements();
        return true;
      } catch {
        iap = null;
        return false;
      }
    })();
  }
  return started;
}

export async function refreshEntitlements(): Promise<void> {
  if (!iap) return;
  try {
    const list = await iap.getAvailablePurchases();
    // xác nhận các giao dịch chưa hoàn tất (Google hoàn tiền nếu quá 3 ngày chưa xác nhận)
    for (const p of list) if (p.purchaseState === 'purchased') void iap.finishTransaction({ purchase: p, isConsumable: false }).catch(() => {});
    set(fromPurchases(list));
  } catch {
    // mất mạng: giữ quyền lợi đã lưu
  }
}

export async function loadProducts(): Promise<StoreProduct[]> {
  if (!(await startBilling()) || !iap) return [];
  const out: StoreProduct[] = [];
  try {
    if (IAP_REMOVE_ADS) {
      const r = (await iap.fetchProducts({ skus: [IAP_REMOVE_ADS], type: 'in-app' })) ?? [];
      for (const p of r) out.push({ id: p.id, kind: 'in-app', title: p.title, price: p.displayPrice });
    }
    if (IAP_MEMBER && MEMBERSHIP_ON) {
      const r = (await iap.fetchProducts({ skus: [IAP_MEMBER], type: 'subs' })) ?? [];
      for (const p of r) {
        const offer = 'subscriptionOffers' in p ? p.subscriptionOffers?.[0] : undefined;
        out.push({ id: p.id, kind: 'subs', title: p.title, price: offer?.displayPrice ?? p.displayPrice, offerToken: offer?.offerTokenAndroid ?? undefined });
      }
    }
  } catch {
    // cửa hàng chưa có sản phẩm / chưa đăng nhập Play
  }
  return out;
}

export async function purchase(p: StoreProduct): Promise<void> {
  if (!iap) throw new Error('Cửa hàng chưa sẵn sàng');
  track('iap_start', { id: p.id });
  if (p.kind === 'subs') {
    await iap.requestPurchase({
      type: 'subs',
      request: {
        apple: { sku: p.id },
        google: { skus: [p.id], subscriptionOffers: p.offerToken ? [{ sku: p.id, offerToken: p.offerToken }] : undefined },
      },
    });
  } else {
    await iap.requestPurchase({ type: 'in-app', request: { apple: { sku: p.id }, google: { skus: [p.id] } } });
  }
}

export async function restore(): Promise<Entitlements> {
  if (await startBilling()) await refreshEntitlements();
  return ent;
}
