import { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { setSurfaceFactory } from '../src/three/surface';
import type { Sect, Temple } from '../src/types';
import { skiaSurfaceFactory } from './app/gl/skiaSurface';
import { HomeScreen } from './app/screens/HomeScreen';
import { TempleScreen } from './app/screens/TempleScreen';

// Texture dựng bằng code (ngói, gỗ, hoành phi) vẽ bằng Skia thay cho <canvas> của web.
setSurfaceFactory(skiaSurfaceFactory);

function Root() {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState<{ temple: Temple; sect: Sect } | null>(null);
  return open ? (
    <TempleScreen temple={open.temple} sect={open.sect} onBack={() => setOpen(null)} insets={insets} />
  ) : (
    <HomeScreen onOpen={(temple, sect) => setOpen({ temple, sect })} insets={insets} />
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Root />
    </SafeAreaProvider>
  );
}
