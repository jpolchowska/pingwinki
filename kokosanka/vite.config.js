import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        bezwzrokowy: fileURLToPath(new URL('./bezwzrokowy.html', import.meta.url)),
      },
    },
  },
});
