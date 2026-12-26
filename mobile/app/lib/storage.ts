import { File, Paths } from 'expo-file-system';

/** Mốc lúc JS của app bắt đầu chạy (module nạp đầu tiên) — đo thời gian mở app trong logcat. */
export const JS_START = Date.now();

/**
 * localStorage cho app: code dùng chung (ví Liên Hoa, túi đồ, lượt viếng chế độ demo…) gọi
 * localStorage đồng bộ như trên web. Dữ liệu giữ trong bộ nhớ, ghi xuống 1 file JSON nhỏ
 * (gộp các lần ghi liên tiếp trong 300 ms) ⇒ không cần thêm thư viện AsyncStorage.
 */
const file = new File(Paths.document, 'dichua-store.json');
let data: Record<string, string> = {};
try {
  if (file.exists) data = JSON.parse(file.textSync()) as Record<string, string>;
} catch {
  data = {};
}

let timer: ReturnType<typeof setTimeout> | null = null;
function flush(): void {
  timer = null;
  try {
    if (!file.exists) file.create();
    file.write(JSON.stringify(data));
  } catch {
    // ổ đầy / lỗi ghi: giữ trong bộ nhớ, lần sau thử lại
  }
}
const schedule = () => {
  if (!timer) timer = setTimeout(flush, 300);
};

const store = {
  get length() {
    return Object.keys(data).length;
  },
  key: (i: number) => Object.keys(data)[i] ?? null,
  getItem: (k: string) => (k in data ? data[k] : null),
  setItem: (k: string, v: string) => {
    data[k] = String(v);
    schedule();
  },
  removeItem: (k: string) => {
    delete data[k];
    schedule();
  },
  clear: () => {
    data = {};
    schedule();
  },
};

(globalThis as unknown as { localStorage: typeof store }).localStorage = store;
export const kv = store;
/** Ghi ngay (gọi khi app vào nền). */
export const flushStorage = () => {
  if (timer) clearTimeout(timer);
  flush();
};
