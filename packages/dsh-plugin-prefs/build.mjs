import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'

const root = new URL('.', import.meta.url).pathname

rmSync(`${root}dist`, { recursive: true, force: true })

await build({
  absWorkingDir: root,
  entryPoints: {
    index: 'src/index.ts',
    server: 'src/server.ts',
    client: 'src/client.ts',
    store: 'src/store.ts',
    fields: 'src/fields.ts',
    version: 'src/version.ts',
    types: 'src/types.ts',
  },
  outdir: 'dist',
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: ['es2023'],
  sourcemap: false,
  external: ['@deepseek-ai/schemastery'],
  logLevel: 'info',
})

execFileSync('node_modules/.bin/tsc', ['-p', 'tsconfig.dts.json'], { cwd: root, stdio: 'inherit' })

// TypeScript keeps the `.ts` specifiers the sources use; a published package
// must point its declarations at the emitted `.js` files instead.
for (const file of readdirSync(`${root}dist`)) {
  if (!file.endsWith('.d.ts')) continue
  const path = `${root}dist/${file}`
  writeFileSync(path, readFileSync(path, 'utf8').replace(/(from '\.\/[^']+)\.ts'/g, "$1.js'"))
}
