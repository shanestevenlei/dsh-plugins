#!/usr/bin/env node
// Builds the workspace packages a plugin links to with `link:` before the
// plugin bundles them.
//
//   node scripts/build-linked-packages.mjs [plugin-directory]
//
// The CI workflow, scripts/release.sh, and npm pack all install and build a
// plugin inside its own directory, so a linked package in packages/ arrives
// without node_modules or dist. This runs their install and build once, and
// leaves an already-built package alone.

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const LINK_PREFIX = 'link:';

function fail(message) {
  console.error(`ERROR: ${message}`);
  process.exit(1);
}

function readManifest(directory) {
  const file = join(directory, 'package.json');
  if (!existsSync(file)) return undefined;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    fail(`${file} is not valid JSON: ${error.message}`);
  }
}

function newestChange(directory) {
  let newest = 0;
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      const path = join(current, entry.name);
      const stats = statSync(path);
      if (entry.isDirectory()) walk(path);
      else newest = Math.max(newest, stats.mtimeMs);
    }
  };
  walk(directory);
  return newest;
}

function run(command, args, cwd) {
  console.log(`  $ ${command} ${args.join(' ')}`.trimEnd());
  const result = spawnSync(command, args, { cwd, stdio: 'inherit' });
  if (result.error) fail(`Could not run ${command}: ${result.error.message}`);
  if (result.status !== 0) fail(`${command} ${args.join(' ')} failed in ${cwd} with exit code ${result.status}`);
}

const pluginDirectory = resolve(process.argv[2] ?? '.');
const plugin = readManifest(pluginDirectory) ?? fail(`No package.json in ${pluginDirectory}`);
const links = Object.entries(plugin.devDependencies ?? {})
  .filter(([, spec]) => typeof spec === 'string' && spec.startsWith(LINK_PREFIX));

for (const [name, spec] of links) {
  const directory = resolve(pluginDirectory, spec.slice(LINK_PREFIX.length));
  const linked = readManifest(directory) ?? fail(`${name} links to ${directory}, which has no package.json`);
  if (typeof linked.scripts?.build !== 'string') continue;

  const output = join(directory, 'dist');
  const built = existsSync(output) && statSync(output).isDirectory()
    && newestChange(directory) <= newestChange(output);
  if (built) {
    console.log(`${name} is already built`);
    continue;
  }

  console.log(`Building ${name} in ${dirname(join(directory, 'package.json'))}`);
  if (!existsSync(join(directory, 'node_modules'))) run('pnpm', ['install', '--frozen-lockfile'], directory);
  run('pnpm', ['run', 'build'], directory);
}
