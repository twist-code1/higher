import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  build: {
    // Three.js and the Rapier WASM module make a single large game chunk on purpose.
    chunkSizeWarningLimit: 5500,
  },
})
