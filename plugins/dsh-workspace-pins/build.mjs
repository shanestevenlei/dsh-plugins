import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const absWorkingDir = fileURLToPath(new URL('.', import.meta.url))

await build({
  absWorkingDir,
  entryPoints: ['src/client.ts'],
  outfile: 'client.js',
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: 'es2022',
  banner: { js: 'window.__ModuleLoader__.load({ id: "dsh-workspace-pins", factory(require) { const module = { exports: {} };' },
  footer: { js: 'return module.exports; } });' },
})

await build({
  absWorkingDir,
  entryPoints: ['src/index.ts'],
  outfile: 'index.js',
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node18',
})
