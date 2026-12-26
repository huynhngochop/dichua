/**
 * Lộ trình tu tập (tự soạn, diễn ý thực hành phổ thông — không chép bản dịch có bản quyền).
 * Lộ trình thiền 7 ngày cho người mới: mỗi ngày một điều để chú tâm, thời gian tăng dần.
 */
export interface CourseDay {
  title: string;
  minutes: number;
  focus: string;
}

export const MEDITATION_COURSE: CourseDay[] = [
  { title: 'Biết mình đang thở', minutes: 3, focus: 'Chỉ cần biết hơi thở vào, hơi thở ra. Tâm chạy đi đâu, nhẹ nhàng đưa về hơi thở.' },
  { title: 'Đếm hơi thở', minutes: 5, focus: 'Đếm từ một tới mười theo mỗi hơi thở ra. Quên số thì bắt đầu lại từ một, không trách mình.' },
  { title: 'Thả lỏng thân', minutes: 5, focus: 'Theo hơi thở, thả lỏng lần lượt trán, vai, tay, bụng, chân. Thân an thì tâm dễ an.' },
  { title: 'Nụ cười nhẹ', minutes: 7, focus: 'Giữ một nụ cười rất nhẹ trên môi. Thở vào biết mình đang có mặt, thở ra mỉm cười.' },
  { title: 'Nghe âm thanh', minutes: 7, focus: 'Để âm thanh quanh mình đến rồi đi như mây qua trời. Không đuổi theo, không xua đi.' },
  { title: 'Lòng từ', minutes: 10, focus: 'Thầm nguyện: mong cho con được an, mong cho người thân được an, mong cho mọi người đều được an.' },
  { title: 'Ngồi yên', minutes: 10, focus: 'Không làm gì thêm. Chỉ ngồi, chỉ thở, chỉ biết. Bảy ngày qua đã là một hạt giống tốt.' },
];

/** Khoá tụng: phát nguyện tụng một bài liên tục số ngày này. */
export const RETREAT_DAYS = [7, 21, 49] as const;
export type RetreatDays = (typeof RETREAT_DAYS)[number];
