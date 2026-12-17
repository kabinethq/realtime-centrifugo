import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

// The runtime plugin (`loadPlugins`): built apart from the panel and installed next to it, in `KABINET_PLUGIN_DIR`.
const outDir = resolve(process.env.KABINET_PLUGIN_DIR ?? 'dist/plugin')

export default defineConfig({
  plugins: [manifest()],
  build: {
    outDir,
    emptyOutDir: true,
    lib: { entry: 'src/plugin.ts', formats: ['es'], fileName: 'index' },
    // One file, so plugin.json's hash covers all of it; the client inside loads when the panel connects anyway.
    rollupOptions: { external: ['@kabinet/api'], output: { inlineDynamicImports: true } },
  },
})

/** Writes `plugin.json`: the module, with a version in its URL (no stale cache) and its SRI hash. No templates, so no
 * Vue to match. */
function manifest(): Plugin {
  return {
    name: 'kabinet-plugin-manifest',
    closeBundle() {
      const content = readFileSync(join(outDir, 'index.js'))
      const hash = (algorithm: string, encoding: 'hex' | 'base64') => createHash(algorithm).update(content).digest(encoding)
      const module = { file: `index.js?v=${hash('sha256', 'hex').slice(0, 12)}`, integrity: `sha384-${hash('sha384', 'base64')}` }
      writeFileSync(join(outDir, 'plugin.json'), JSON.stringify({ name: 'realtime-centrifugo', module }, null, 2) + '\n')
    },
  }
}
