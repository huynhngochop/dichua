/**
 * Lời nhắc ngắn của thầy trong chùa (tự soạn, diễn ý giáo lý phổ thông — không chép bản dịch có bản quyền).
 * Thêm lời: chỉ cần thêm 1 dòng; dùng `teachingFor(seed)` để chọn ổn định theo ngày.
 */
export const TEACHINGS: readonly string[] = [
  'Bước chậm lại một chút. Biết mình đang bước, ấy là đang tu.',
  'Thắp nén hương là thắp lên lòng thành. Lòng thành thì hương nào cũng thơm.',
  'Giận như lửa trong nhà mình. Dập lửa trước, rồi hãy nói chuyện phải trái.',
  'Một hơi thở vào biết là thở vào, một hơi thở ra biết là thở ra. Thế là đủ cho lúc này.',
  'Bố thí không đo bằng nhiều ít, mà đo bằng tâm không mong cầu.',
  'Lời nói dịu dàng không tốn tiền mà làm người khác ấm cả ngày.',
  'Quét lá ngoài sân cũng là quét bụi trong lòng.',
  'Đừng vội trách người. Hãy hỏi mình đã hiểu người ấy được bao nhiêu.',
  'Vô thường không phải để buồn, mà để biết quý những gì đang có.',
  'Ăn một bữa cơm, nhớ ơn người trồng lúa, người nấu cơm.',
  'Tâm bình thì thế giới bình. Muốn đổi cảnh, trước hết đổi lòng.',
  'Biết đủ là giàu. Còn thấy thiếu thì có bao nhiêu cũng nghèo.',
  'Hiếu thảo với cha mẹ là lễ Phật gần nhất.',
  'Lạy Phật là cúi cái ngã xuống, không phải cúi cái lưng.',
  'Việc lành nhỏ mấy cũng làm, việc dữ nhỏ mấy cũng tránh.',
];

export function teachingFor(seed: number): string {
  const n = TEACHINGS.length;
  return TEACHINGS[((Math.floor(seed) % n) + n) % n];
}

/** Giờ công phu khuya (4–6 h) và chiều (17–19 h) theo giờ trên máy. */
export function isChantHour(hour: number): boolean {
  const h = ((hour % 24) + 24) % 24;
  return (h >= 4 && h < 6) || (h >= 17 && h < 19);
}
