import { useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { activeEvent } from '../../../src/data/events';
import { config } from '../../../src/lib/config';
import { CATALOG, CATEGORY_LABEL, type CatalogItem, type ItemCategory } from '../../../src/data/catalog';
import { AD_REWARD, adRewardsLeft, buy, claimAdReward, getInventory, getShop, type Inventory } from '../../../src/lib/shop';
import { loadProducts, purchase, restore, useEntitlements, type StoreProduct } from '../lib/billing';
import { track } from '../lib/telemetry';
import { showRewarded } from '../ui/AdBanner';
import { errText, toast, useBalance } from '../state';
import { C } from '../theme';
import { Balance, Btn, Chip, ChipRow, Header, k } from '../ui/kit';

const CATS: ItemCategory[] = ['flower', 'fruit', 'lamp', 'votive', 'decor', 'outfit', 'beads', 'bracelet'];
export const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

/** Tab Cửa hàng: lễ vật (dùng 1 lần ở chùa), trang phục và chuỗi hạt (mặc/đeo lâu dài). */
export function ShopScreen({ top, initial, onClose, bottom = 0 }: { top: number; initial?: ItemCategory; onClose?: () => void; bottom?: number }) {
  const balance = useBalance();
  const [cat, setCat] = useState<ItemCategory>(initial ?? 'flower');
  const [items, setItems] = useState<CatalogItem[]>(CATALOG);
  const [inv, setInv] = useState<Inventory>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [bought, setBought] = useState<string | null>(null);

  const ent = useEntitlements();
  const [adsLeft, setAdsLeft] = useState(0);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  useEffect(() => {
    void getShop().then(setItems).catch(() => {});
    void getInventory().then(setInv).catch(() => {});
    void adRewardsLeft().then(setAdsLeft).catch(() => {});
    void loadProducts().then(setProducts).catch(() => {});
  }, []);

  const watchAd = async () => {
    setBusy('ad');
    try {
      track('rewarded_start');
      if (!(await showRewarded())) {
        toast('Chưa xem hết quảng cáo — chưa nhận được quà');
        return;
      }
      const r = await claimAdReward();
      setAdsLeft(r.left);
      toast(`+${AD_REWARD} Liên Hoa · cảm ơn bạn đã ủng hộ`);
      track('rewarded_done', { left: r.left });
    } catch (e) {
      toast(errText(e));
    } finally {
      setBusy(null);
    }
  };
  const buyStore = async (p: StoreProduct) => {
    try {
      await purchase(p);
    } catch (e) {
      toast(errText(e));
    }
  };

  // Vật phẩm theo mùa lễ chỉ bán trong dịp lễ (món đã mua vẫn hiện để biết đang có)
  const season = useMemo(() => activeEvent(new Date(), config().disabledEvents)?.id ?? null, []);
  const list = useMemo(
    () => items.filter((i) => i.category === cat && (!i.event || i.event === season || (inv[i.id] ?? 0) > 0)).sort((a, b) => Number(!!b.event) - Number(!!a.event)),
    [items, cat, season, inv],
  );

  const doBuy = async (it: CatalogItem, qty: number) => {
    setBusy(it.id);
    try {
      const r = await buy(it.id, qty);
      setInv((v) => ({ ...v, [it.id]: r.qty }));
      setBought(`${qty > 1 ? `${qty} ` : ''}${it.name.toLowerCase()}`);
      if (!onClose) toast(it.consumable ? `Đã mua ${qty} ${it.name.toLowerCase()} — dâng ở chùa trong mục Lễ vật` : it.category === 'decor' ? `Đã mua ${it.name} — bày trong Am thất (mục Cá nhân)` : `Đã mua ${it.name} — mặc/đeo trong mục Cá nhân`);
    } catch (e) {
      toast(errText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Cửa hàng" sub="Đổi điểm Liên Hoa lấy lễ vật và trang phục" top={top} onBack={onClose} right={<Balance value={balance} />} />
      <ChipRow>
        {CATS.map((c) => <Chip key={c} label={CATEGORY_LABEL[c]} on={c === cat} onPress={() => setCat(c)} />)}
      </ChipRow>
      <FlatList
        data={list}
        ListHeaderComponent={
          <View style={{ gap: 10 }}>
            <Text style={k.muted}>Liên Hoa là điểm tích từ việc lành trong app: không mua bằng tiền, không quy đổi ra tiền.</Text>
            {adsLeft > 0 && !ent.member ? (
              <View style={s.row}>
                <Text style={{ fontSize: 26 }} accessibilityElementsHidden>🎬</Text>
                <View style={{ flex: 1 }}>
                  <Text style={s.t}>{`Xem quảng cáo nhận ${AD_REWARD} Liên Hoa`}</Text>
                  <Text style={k.muted}>{`Còn ${adsLeft} lượt hôm nay · tự nguyện, không bắt buộc`}</Text>
                </View>
                <Btn label="Xem" small kind="ghost" onPress={() => void watchAd()} disabled={busy !== null} />
              </View>
            ) : null}
            {products.length ? (
              <View style={[s.row, { flexDirection: 'column', alignItems: 'stretch' }]}>
                <Text style={s.t}>Ủng hộ Đi Chùa</Text>
                {products.map((p) => {
                  const has = p.kind === 'subs' ? ent.member : ent.noAds;
                  return (
                    <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={s.t}>{p.kind === 'subs' ? 'Hội viên Tịnh Tâm' : 'Gỡ quảng cáo'}</Text>
                        <Text style={k.muted}>{p.kind === 'subs' ? 'Không quảng cáo, huy hiệu người ủng hộ · huỷ bất cứ lúc nào' : 'Mua một lần, không còn quảng cáo'}</Text>
                      </View>
                      {has ? <Text style={s.own}>Đã có</Text> : <Btn label={p.price} small onPress={() => void buyStore(p)} />}
                    </View>
                  );
                })}
                <Btn label="Khôi phục giao dịch" small kind="ghost" onPress={() => void restore().then((e) => toast(e.noAds || e.member ? 'Đã khôi phục' : 'Không có giao dịch nào'))} />
              </View>
            ) : null}
          </View>
        }
        keyExtractor={(x) => x.id}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: onClose && bought ? 96 : 16 }}
        renderItem={({ item }) => {
          const have = inv[item.id] ?? 0;
          const owned = !item.consumable && (item.free || have > 0);
          return (
            <View style={s.row}>
              <View style={[s.sw, { backgroundColor: hex(item.color) }]} accessibilityElementsHidden />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.t}>{item.name}{item.event ? '  · Mùa lễ' : ''}</Text>
                <Text style={k.muted}>{item.desc}</Text>
                <Text style={s.price}>{item.free ? 'Miễn phí' : `❀ ${item.price}`}{item.consumable && have ? ` · đang có ${have}` : ''}</Text>
              </View>
              {owned ? (
                <Text style={s.own}>Đã có</Text>
              ) : item.consumable ? (
                <View style={{ gap: 6 }}>
                  <Btn label="Mua 1" small onPress={() => void doBuy(item, 1)} disabled={busy !== null || balance < item.price} />
                  <Btn label="Mua 5" small kind="ghost" onPress={() => void doBuy(item, 5)} disabled={busy !== null || balance < item.price * 5} />
                </View>
              ) : (
                <Btn label="Mua" small onPress={() => void doBuy(item, 1)} disabled={busy !== null || balance < item.price} />
              )}
            </View>
          );
        }}
      />
      {onClose && bought ? (
        <View style={[s.done, { bottom: 10 + bottom }]} accessibilityLiveRegion="polite">
          <Text style={[s.t, { flex: 1 }]} numberOfLines={2}>{`Đã mua ${bought}`}</Text>
          <Btn label="Xong, quay lại" small onPress={onClose} />
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: C.panel, borderWidth: 1, borderColor: C.line },
  sw: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: C.gold },
  t: { color: C.ink, fontSize: 15, fontWeight: '700' },
  price: { color: C.gold, fontWeight: '700', marginTop: 2 },
  own: { color: C.muted, fontWeight: '600' },
  done: { position: 'absolute', left: 10, right: 10, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: '#1a120df2', borderWidth: 1, borderColor: C.gold },
});
