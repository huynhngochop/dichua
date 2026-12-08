/**
 * Đường dẫn model người .glb (tuỳ chọn). Không import three.js ⇒ trang đăng nhập vẫn nhẹ.
 * - Web: main.ts điền từ biến môi trường Vite (VITE_AVATAR_*_GLB).
 * - App di động: điền từ cấu hình app (hoặc để trống ⇒ dùng người dựng bằng code).
 */
export const GLB_URLS: { male?: string; female?: string } = {};

export function setGlbUrls(u: { male?: string; female?: string }): void {
  GLB_URLS.male = u.male || undefined;
  GLB_URLS.female = u.female || undefined;
}
