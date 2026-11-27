import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  base: './',
  build: {
    target: 'es2020',
    sourcemap: false,
    reportCompressedSize: true,
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        // three.js và supabase tách chunk riêng để cache lâu dài giữa các bản deploy
        manualChunks: {
          three: ['three'],
          supabase: ['@supabase/supabase-js'],
        },
      },
    },
  },
  esbuild: {
    // Không mang console/debugger vào bản release
    drop: command === 'build' ? ['console', 'debugger'] : [],
    legalComments: 'none',
  },
}));
