import './app/lib/storage'; // phải chạy trước mọi module dùng localStorage
import './app/lib/fontScale'; // chế độ chữ lớn: trước mọi StyleSheet.create
import './app/lib/backend'; // nối Supabase nếu có cấu hình (trước mọi lệnh gọi API)
import { registerRootComponent } from 'expo';
import { Platform } from 'react-native';
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import App from './App';
import { widgetTaskHandler } from './app/widget/widget';

registerRootComponent(App);
if (Platform.OS === 'android') registerWidgetTaskHandler(widgetTaskHandler);
