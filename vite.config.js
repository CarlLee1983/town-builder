import { defineConfig } from 'vite';

// Phaser 本身就約 1.5 MB，單一 chunk 是預期結果。
export default defineConfig({
  build: { chunkSizeWarningLimit: 1700 },
});
