#!/usr/bin/env node
// Resolves a release tag such as "dsh-workspace-pins@0.1.1" to exactly one package
// under plugins/ or packages/.
//
// Usage: node scripts/resolve-package.mjs <tag>
//
// Writes `name`, `version` and `dir` to $GITHUB_OUTPUT when set, and always prints
// the same three values to stdout. Exits non-zero when the tag does not match exactly
// one package under plugins/ or packages/, or when the package version differs from
// the tag version.

import { appendFile, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import process from 'node:process';

const SEMVER = String.raw`\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?`;
const TAG_PATTERN = new RegExp(String.raw`^(@[^/@]+\/[^/@]+|[^/@]+)@(${SEMVER})$`);

// plugins/ holds the DSH plugins; packages/ holds the shared libraries they build against.
const ROOTS = ['plugins', 'packages'];

function fail(message) {
  console.error(process.env.GITHUB_ACTIONS ? `::error::${message}` : message);
  process.exit(1);
}

async function listPackages(root) {
  const found = [];
  for (const folder of ROOTS) {
    const parent = join(root, folder);
    let entries;
    try {
      entries = await readdir(parent, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const dir = join(parent, entry.name);
      let manifest;
      try {
        manifest = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'));
      } catch {
        continue;
      }
      if (typeof manifest.name !== 'string' || typeof manifest.version !== 'string') continue;
      found.push({ name: manifest.name, version: manifest.version, dir, manifest });
    }
  }
  return found;
}

function writeOutputs(outputs) {
  const lines = Object.entries(outputs).map(([key, value]) => `${key}=${value}`);
  console.log(lines.join('\n'));
  if (process.env.GITHUB_OUTPUT) {
    return appendFile(process.env.GITHUB_OUTPUT, `${lines.join('\n')}\n`);
  }
}

const tag = process.argv[2];
if (!tag) fail('Usage: node scripts/resolve-package.mjs <tag>');

const match = TAG_PATTERN.exec(tag);
if (!match) {
  fail(`Tag "${tag}" is not in the form <package-name>@<version>, for example dsh-workspace-pins@0.1.1.`);
}
const [, tagName, tagVersion] = match;

const root = process.env.GITHUB_WORKSPACE || process.cwd();
const packages = await listPackages(root);
if (packages.length === 0) fail(`No packages with a name and version found under plugins/ or packages/ in ${root}.`);
const named = packages.filter((entry) => entry.name === tagName);

if (named.length === 0) {
  const known = packages.map((entry) => entry.name).sort().join(', ');
  fail(`No package under plugins/ or packages/ is named "${tagName}". Known packages: ${known}.`);
}
if (named.length > 1) {
  const dirs = named.map((entry) => entry.dir).join(', ');
  fail(`Package name "${tagName}" is used by more than one directory: ${dirs}. Package names must be unique.`);
}

const found = named[0];
if (found.manifest.private === true) {
  fail(`Package "${tagName}" is private and cannot be published.`);
}
if (found.version !== tagVersion) {
  fail(`Tag version ${tagVersion} does not match ${tagName} package.json version ${found.version}.`);
}

const relativeDir = found.dir.slice(root.length + 1);
await writeOutputs({ name: found.name, version: found.version, dir: relativeDir });
