import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('.', import.meta.url));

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
