/**
 * Bản ghi cho chế độ "tụng theo" — chỉ dùng nguồn có giấy phép cho phép dùng thương mại (app có quảng cáo):
 * CC0, CC BY, hoặc phạm vi công cộng. Phát trực tuyến từ nguồn gốc, không đóng gói vào app.
 * Thêm bản ghi: ghi đủ tác giả, giấy phép, trang nguồn; KHÔNG dùng CC BY-NC / ND hay nguồn không rõ giấy phép.
 */
export interface Recording {
  id: string;
  title: string;
  desc: string;
  url: string;
  author: string;
  license: 'CC0' | 'CC BY 4.0' | 'Phạm vi công cộng';
  source: string;
  /** Thời lượng gần đúng (giây). */
  duration: number;
  /** Tông phù hợp (null = mọi tông). */
  sects: string[] | null;
}

export const RECORDINGS: Recording[] = [
  {
    id: 'wat-sensaikharam',
    title: 'Chư tăng tụng kinh Pali — chùa Wat Sensaikharam (Lào)',
    desc: 'Thời khoá tụng kinh của chư tăng Nam tông, ghi âm tại chùa.',
    url: 'https://cdn.freesound.org/previews/179/179652_2409224-lq.mp3',
    author: 'RTB45',
    license: 'CC BY 4.0',
    source: 'https://freesound.org/s/179652/',
    duration: 458,
    sects: ['nam-tong', 'khat-si'],
  },
  {
    id: 'monk-chant',
    title: 'Một vị tăng tụng niệm (đoạn ngắn)',
    desc: 'Giọng tụng trầm của một vị tăng, hợp để niệm theo nhịp.',
    url: 'https://cdn.freesound.org/previews/30/30199_235387-lq.mp3',
    author: 'bondegi',
    license: 'CC BY 4.0',
    source: 'https://freesound.org/s/30199/',
    duration: 18,
    sects: null,
  },
  {
    id: 'heart-sutra-librivox',
    title: 'Tâm Kinh (bản đọc tiếng Anh, LibriVox)',
    desc: 'Bát Nhã Tâm Kinh — bản dịch cổ của Samuel Beal, đọc bởi tình nguyện viên LibriVox.',
    url: 'https://archive.org/download/diamond_sutra_and_heart_sutra_2301_librivox/diamondheartsutra_01_unknown_64kb.mp3',
    author: 'Geoffrey Edwards (LibriVox)',
    license: 'Phạm vi công cộng',
    source: 'https://archive.org/details/diamond_sutra_and_heart_sutra_2301_librivox',
    duration: 290,
    sects: ['bac-tong', 'truc-lam'],
  },
];

/** Âm thanh nền tuỳ chọn cho thiền (thay cho nhạc tổng hợp nếu người dùng chọn). */
export const AMBIENT: Recording[] = [
  {
    id: 'singing-bowl',
    title: 'Chuông xoay (singing bowl)',
    desc: 'Tiếng chuông xoay ngân dài cho thiền định.',
    url: 'https://cdn.freesound.org/previews/449/449950_1844073-lq.mp3',
    author: 'steffcaffrey',
    license: 'CC0',
    source: 'https://freesound.org/s/449950/',
    duration: 58,
    sects: null,
  },
  {
    id: 'temple-bell',
    title: 'Chuông chùa',
    desc: 'Một hồi chuông chùa ngân xa.',
    url: 'https://cdn.freesound.org/previews/668/668647_1431924-lq.mp3',
    author: 'tec_studio',
    license: 'CC0',
    source: 'https://freesound.org/s/668647/',
    duration: 13,
    sects: null,
  },
];

export const recordingsFor = (sect: string): Recording[] => RECORDINGS.filter((r) => !r.sects || r.sects.includes(sect));
