// Đường import phần lõi Skia (không kéo phần animation cần react-native-reanimated).
// Gói không phát hành .d.ts cho đường này ⇒ mượn kiểu của gói gốc.
declare module '@shopify/react-native-skia/lib/module/skia' {
  export { AlphaType, ColorType, PaintStyle, Skia, TileMode, matchFont } from '@shopify/react-native-skia';
}

declare module '@shopify/react-native-skia/lib/module/skia/NativeSetup';
