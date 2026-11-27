/**
 * Nghi thức tụng niệm theo tông. Chỉ dùng kinh văn cổ (Hán Việt, Pali, chân ngôn) —
 * không chép bản dịch hiện đại có bản quyền. `say` = cách đọc cho giọng đọc tiếng Việt
 * (Pali/Phạn đọc theo âm Việt như nhiều chùa vẫn tụng).
 */
export interface ChantLine {
  text: string;
  say?: string;
  /** Thỉnh chuông sau câu này. */
  bell?: boolean;
}

export interface Ritual {
  id: string;
  name: string;
  desc: string;
  /** Nhịp mõ / trống (nhịp mỗi phút); 0 = không gõ. */
  bpm: number;
  beat: 'mo' | 'drum' | 'none';
  /** Tư thế khi tụng. */
  pose: 'kneel' | 'sit' | 'bow';
  /** Giọng: cao độ & tốc độ đọc. */
  voice: { pitch: number; rate: number };
  lines: ChantLine[];
}

const rep = (line: ChantLine, n: number, bellLast = true): ChantLine[] =>
  Array.from({ length: n }, (_, i) => ({ ...line, bell: bellLast && i === n - 1 }));

const HOI_HUONG: Ritual = {
  id: 'hoi-huong',
  name: 'Hồi hướng công đức',
  desc: 'Bài kệ hồi hướng (Hán Việt) đọc cuối mỗi thời khoá.',
  bpm: 60,
  beat: 'mo',
  pose: 'kneel',
  voice: { pitch: 0.85, rate: 0.72 },
  lines: [
    { text: 'Nguyện dĩ thử công đức,' },
    { text: 'Phổ cập ư nhất thiết,' },
    { text: 'Ngã đẳng dữ chúng sanh,' },
    { text: 'Giai cộng thành Phật đạo.', bell: true },
  ],
};

const TAM_KINH: Ritual = {
  id: 'tam-kinh',
  name: 'Bát Nhã Tâm Kinh',
  desc: 'Ma ha Bát nhã Ba la mật đa Tâm kinh — bản Hán Việt.',
  bpm: 92,
  beat: 'mo',
  pose: 'kneel',
  voice: { pitch: 0.82, rate: 0.9 },
  lines: [
    { text: 'Ma ha Bát nhã Ba la mật đa Tâm kinh.', bell: true },
    { text: 'Quán Tự Tại Bồ Tát hành thâm Bát nhã Ba la mật đa thời,' },
    { text: 'chiếu kiến ngũ uẩn giai không, độ nhất thiết khổ ách.' },
    { text: 'Xá Lợi Tử! Sắc bất dị không, không bất dị sắc,' },
    { text: 'sắc tức thị không, không tức thị sắc,' },
    { text: 'thọ tưởng hành thức diệc phục như thị.' },
    { text: 'Xá Lợi Tử! Thị chư pháp không tướng,' },
    { text: 'bất sanh bất diệt, bất cấu bất tịnh, bất tăng bất giảm.' },
    { text: 'Thị cố không trung vô sắc, vô thọ tưởng hành thức,' },
    { text: 'vô nhãn nhĩ tỷ thiệt thân ý, vô sắc thanh hương vị xúc pháp,' },
    { text: 'vô nhãn giới nãi chí vô ý thức giới,' },
    { text: 'vô vô minh diệc vô vô minh tận,' },
    { text: 'nãi chí vô lão tử diệc vô lão tử tận,' },
    { text: 'vô khổ tập diệt đạo, vô trí diệc vô đắc.' },
    { text: 'Dĩ vô sở đắc cố, Bồ đề tát đỏa y Bát nhã Ba la mật đa cố,' },
    { text: 'tâm vô quái ngại, vô quái ngại cố, vô hữu khủng bố,' },
    { text: 'viễn ly điên đảo mộng tưởng, cứu cánh Niết bàn.' },
    { text: 'Tam thế chư Phật y Bát nhã Ba la mật đa cố,' },
    { text: 'đắc A nậu đa la Tam miệu Tam bồ đề.' },
    { text: 'Cố tri Bát nhã Ba la mật đa thị đại thần chú, thị đại minh chú,' },
    { text: 'thị vô thượng chú, thị vô đẳng đẳng chú,' },
    { text: 'năng trừ nhất thiết khổ, chân thật bất hư.' },
    { text: 'Cố thuyết Bát nhã Ba la mật đa chú, tức thuyết chú viết:' },
    { text: 'Yết đế yết đế, ba la yết đế, ba la tăng yết đế, bồ đề tát bà ha.', bell: true },
  ],
};

const NIEM_A_DI_DA: Ritual = {
  id: 'niem-phat',
  name: 'Niệm Phật A Di Đà',
  desc: 'Pháp môn Tịnh độ: chí tâm xưng niệm danh hiệu Phật A Di Đà.',
  bpm: 76,
  beat: 'mo',
  pose: 'kneel',
  voice: { pitch: 0.85, rate: 0.75 },
  lines: [{ text: 'Nam mô Tây phương Cực lạc thế giới Đại từ Đại bi A Di Đà Phật.', bell: true }, ...rep({ text: 'Nam mô A Di Đà Phật.' }, 10)],
};

const NIEM_BON_SU = (pose: Ritual['pose']): Ritual => ({
  id: 'bon-su',
  name: 'Niệm danh hiệu Bổn Sư',
  desc: 'Xưng niệm danh hiệu Đức Bổn Sư Thích Ca Mâu Ni Phật.',
  bpm: 66,
  beat: 'mo',
  pose,
  voice: { pitch: 0.82, rate: 0.72 },
  lines: rep({ text: 'Nam mô Bổn Sư Thích Ca Mâu Ni Phật.' }, 7),
});

const QUY_Y_VN: Ritual = {
  id: 'quy-y',
  name: 'Quy y Tam Bảo',
  desc: 'Phát nguyện nương tựa Phật, Pháp, Tăng.',
  bpm: 60,
  beat: 'mo',
  pose: 'kneel',
  voice: { pitch: 0.88, rate: 0.75 },
  lines: [
    { text: 'Quy y Phật, quy y Pháp, quy y Tăng.', bell: true },
    { text: 'Con xin quy y Phật, đấng giác ngộ viên mãn.' },
    { text: 'Con xin quy y Pháp, con đường giải thoát.' },
    { text: 'Con xin quy y Tăng, đoàn thể thanh tịnh hoà hợp.', bell: true },
  ],
};

export const RITUALS: Record<string, Ritual[]> = {
  'bac-tong': [NIEM_A_DI_DA, TAM_KINH, QUY_Y_VN, HOI_HUONG],
  'truc-lam': [{ ...TAM_KINH, bpm: 84 }, NIEM_BON_SU('sit'), { ...HOI_HUONG, pose: 'sit' }],
  'khat-si': [NIEM_BON_SU('kneel'), NIEM_A_DI_DA, QUY_Y_VN, HOI_HUONG],
  'nam-tong': [
    {
      id: 'namo-tassa',
      name: 'Lễ bái Đức Phật (Namo tassa)',
      desc: 'Kính lễ Đức Thế Tôn, bậc A-la-hán, Chánh Đẳng Giác — tụng tiếng Pali.',
      bpm: 0,
      beat: 'none',
      pose: 'kneel',
      voice: { pitch: 0.9, rate: 0.78 },
      lines: rep({ text: 'Namo tassa bhagavato arahato sammāsambuddhassa.', say: 'Na mô tát xa, pha ga qua tô, a ra ha tô, xam ma xam bút đát xa.' }, 3),
    },
    {
      id: 'tisarana',
      name: 'Tam quy (Tisaraṇa)',
      desc: 'Quy y Phật – Pháp – Tăng, ba lần — tiếng Pali.',
      bpm: 0,
      beat: 'none',
      pose: 'kneel',
      voice: { pitch: 0.9, rate: 0.8 },
      lines: [
        { text: 'Buddhaṃ saraṇaṃ gacchāmi.', say: 'Bút đăng xa ra năng gát cha mi.' },
        { text: 'Dhammaṃ saraṇaṃ gacchāmi.', say: 'Đăm măng xa ra năng gát cha mi.' },
        { text: 'Saṅghaṃ saraṇaṃ gacchāmi.', say: 'Xăng găng xa ra năng gát cha mi.', bell: true },
        { text: 'Dutiyampi Buddhaṃ saraṇaṃ gacchāmi.', say: 'Đu ti dăm pi bút đăng xa ra năng gát cha mi.' },
        { text: 'Dutiyampi Dhammaṃ saraṇaṃ gacchāmi.', say: 'Đu ti dăm pi đăm măng xa ra năng gát cha mi.' },
        { text: 'Dutiyampi Saṅghaṃ saraṇaṃ gacchāmi.', say: 'Đu ti dăm pi xăng găng xa ra năng gát cha mi.', bell: true },
        { text: 'Tatiyampi Buddhaṃ saraṇaṃ gacchāmi.', say: 'Ta ti dăm pi bút đăng xa ra năng gát cha mi.' },
        { text: 'Tatiyampi Dhammaṃ saraṇaṃ gacchāmi.', say: 'Ta ti dăm pi đăm măng xa ra năng gát cha mi.' },
        { text: 'Tatiyampi Saṅghaṃ saraṇaṃ gacchāmi.', say: 'Ta ti dăm pi xăng găng xa ra năng gát cha mi.', bell: true },
      ],
    },
    {
      id: 'pancasila',
      name: 'Ngũ giới (Pañcasīla)',
      desc: 'Thọ trì năm giới — tiếng Pali.',
      bpm: 0,
      beat: 'none',
      pose: 'kneel',
      voice: { pitch: 0.9, rate: 0.8 },
      lines: [
        { text: 'Pāṇātipātā veramaṇī sikkhāpadaṃ samādiyāmi.', say: 'Pa na ti pa ta vê ra ma ni xích kha pa đăng xa ma đi da mi.' },
        { text: 'Adinnādānā veramaṇī sikkhāpadaṃ samādiyāmi.', say: 'A đin na đa na vê ra ma ni xích kha pa đăng xa ma đi da mi.' },
        { text: 'Kāmesu micchācārā veramaṇī sikkhāpadaṃ samādiyāmi.', say: 'Ka mê xu mích cha cha ra vê ra ma ni xích kha pa đăng xa ma đi da mi.' },
        { text: 'Musāvādā veramaṇī sikkhāpadaṃ samādiyāmi.', say: 'Mu xa qua đa vê ra ma ni xích kha pa đăng xa ma đi da mi.' },
        { text: 'Surāmerayamajjapamādaṭṭhānā veramaṇī sikkhāpadaṃ samādiyāmi.', say: 'Xu ra mê ra da mát cha pa ma đát tha na vê ra ma ni xích kha pa đăng xa ma đi da mi.', bell: true },
      ],
    },
  ],
  'kim-cang': [
    {
      id: 'om-mani',
      name: 'Lục tự Đại minh chân ngôn',
      desc: 'Trì tụng sáu âm Oṃ maṇi padme hūṃ của Bồ Tát Quán Thế Âm.',
      bpm: 50,
      beat: 'drum',
      pose: 'sit',
      voice: { pitch: 0.55, rate: 0.7 },
      lines: rep({ text: 'Oṃ maṇi padme hūṃ', say: 'Ôm ma ni pát mê hùm' }, 21),
    },
    { ...QUY_Y_VN, beat: 'drum', bpm: 50, pose: 'sit', voice: { pitch: 0.6, rate: 0.72 } },
    { ...HOI_HUONG, beat: 'drum', bpm: 50, pose: 'sit', voice: { pitch: 0.6, rate: 0.7 } },
  ],
};

export const ritualsFor = (sect: string): Ritual[] => RITUALS[sect] ?? RITUALS['bac-tong'];
