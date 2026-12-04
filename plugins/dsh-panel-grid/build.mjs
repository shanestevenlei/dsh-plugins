import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('.', import.meta.url));
const prefs = fileURLToPath(new URL('../../packages/dsh-plugin-prefs/dist/client.js', import.meta.url));
const i18n = fileURLToPath(new URL('../../packages/dsh-plugin-i18n/dist/client.js', import.meta.url));

if (!existsSync(prefs)) {
  throw new Error('Build the shared preference package first: pnpm --dir packages/dsh-plugin-prefs build');
}

if (!existsSync(i18n)) {
  throw new Error('Build the shared locale package first: pnpm --dir packages/dsh-plugin-i18n build');
}

await build({
  absWorkingDir: root,
  entryPoints: ['src/client.ts'],
  outfile: 'client.js',
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  external: ['react', '@deepseek-ai/dsh-client-ui-primitives'],
  banner: { js: 'window.__ModuleLoader__.load({ id: "dsh-panel-grid", factory(require) { const module = { exports: {} };' },
  footer: { js: 'return module.exports; } });' },
});

await build({
  absWorkingDir: root,
  entryPoints: ['src/index.ts'],
  outfile: 'index.js',
  bundle: true,
  format: 'esm',
  platform: 'node',
});
