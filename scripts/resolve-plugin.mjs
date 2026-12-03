#!/usr/bin/env node
// Resolves a release tag such as "dsh-workspace-pins@0.1.1" to exactly one plugin package.
//
// Usage: node scripts/resolve-plugin.mjs <tag>
//
// Writes `name`, `version` and `dir` to $GITHUB_OUTPUT when set, and always prints
// the same three values to stdout. Exits non-zero when the tag does not match exactly
// one package under plugins/ or when the package version differs from the tag version.

import { appendFile, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import process from 'node:process';

const SEMVER = String.raw`\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?`;
const TAG_PATTERN = new RegExp(String.raw`^(@[^/@]+\/[^/@]+|[^/@]+)@(${SEMVER})$`);

function fail(message) {
  console.error(process.env.GITHUB_ACTIONS ? `::error::${message}` : message);
  process.exit(1);
}

async function listPlugins(root) {
  const pluginsDir = join(root, 'plugins');
  let entries;
  try {
    entries = await readdir(pluginsDir, { withFileTypes: true });
  } catch {
    fail(`No plugins/ directory found under ${root}.`);
  }

  const packages = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = join(pluginsDir, entry.name);
    let manifest;
    try {
      manifest = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'));
    } catch {
      continue;
    }
    if (typeof manifest.name !== 'string' || typeof manifest.version !== 'string') continue;
    packages.push({ name: manifest.name, version: manifest.version, dir, manifest });
  }
  return packages;
}

function writeOutputs(outputs) {
  const lines = Object.entries(outputs).map(([key, value]) => `${key}=${value}`);
  console.log(lines.join('\n'));
  if (process.env.GITHUB_OUTPUT) {
    return appendFile(process.env.GITHUB_OUTPUT, `${lines.join('\n')}\n`);
  }
}

const tag = process.argv[2];
if (!tag) fail('Usage: node scripts/resolve-plugin.mjs <tag>');

const match = TAG_PATTERN.exec(tag);
if (!match) {
  fail(`Tag "${tag}" is not in the form <plugin-name>@<version>, for example dsh-workspace-pins@0.1.1.`);
}
const [, tagName, tagVersion] = match;

const root = process.env.GITHUB_WORKSPACE || process.cwd();
const packages = await listPlugins(root);
const named = packages.filter((entry) => entry.name === tagName);

if (named.length === 0) {
  const known = packages.map((entry) => entry.name).sort().join(', ') || '(none)';
  fail(`No package under plugins/ is named "${tagName}". Known packages: ${known}.`);
}
if (named.length > 1) {
  const dirs = named.map((entry) => entry.dir).join(', ');
  fail(`Package name "${tagName}" is used by more than one directory: ${dirs}. Package names must be unique.`);
}

const plugin = named[0];
if (plugin.manifest.private === true) {
  fail(`Package "${tagName}" is private and cannot be published.`);
}
if (plugin.version !== tagVersion) {
  fail(`Tag version ${tagVersion} does not match ${tagName} package.json version ${plugin.version}.`);
}

const relativeDir = plugin.dir.slice(root.length + 1);
await writeOutputs({ name: plugin.name, version: plugin.version, dir: relativeDir });
