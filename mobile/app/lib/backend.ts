import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { DB_SCHEMA, setSupabase } from '../../../src/lib/supabase';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './env';
import { kv } from './storage';

/**
 * Nối app với cùng Supabase của bản web (ví Liên Hoa, túi đồ, nhân vật, nhiệm vụ, lời nguyện dùng chung).
 * Phiên đăng nhập lưu trong kho cục bộ của app; không đọc URL (đăng nhập bằng mã email, không mở link).
 */
if (SUPABASE_URL && SUPABASE_ANON_KEY) {
  setSupabase(
    createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      db: { schema: DB_SCHEMA },
      auth: { storage: kv, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      realtime: { params: { eventsPerSecond: 5 } },
    }),
  );
}
