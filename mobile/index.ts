import './app/lib/storage'; // phải chạy trước mọi module dùng localStorage
import './app/lib/fontScale'; // chế độ chữ lớn: trước mọi StyleSheet.create
import './app/lib/backend'; // nối Supabase nếu có cấu hình (trước mọi lệnh gọi API)
import { registerRootComponent } from 'expo';
import { Platform } from 'react-native';
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import { TextSizeGate } from './app/TextSizeGate';
import { widgetTaskHandler } from './app/widget/widget';

// App nạp lười trong TextSizeGate (sau khi chọn cỡ chữ ở lần cài mới)
registerRootComponent(TextSizeGate);
if (Platform.OS === 'android') registerWidgetTaskHandler(widgetTaskHandler);
