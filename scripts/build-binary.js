#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { build } from 'esbuild';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');
const buildNode = process.env.SESSION_ATLAS_BUILD_NODE || process.execPath;
const binary = path.join(dist, process.platform === 'win32' ? 'session-atlas.exe' : 'session-atlas');
const assets = {};
for (const [route, file] of [['/', 'index.html'], ['/app.js', 'app.js'], ['/style.css', 'style.css']]) {
  assets[route] = await fs.readFile(path.join(root, 'public', file), 'utf8');
}
await fs.mkdir(dist, { recursive: true });
await build({
  stdin: { contents: `globalThis.__SESSION_ATLAS_ASSETS__ = ${JSON.stringify(assets)};\nimport('./bin/session-atlas.js');`, resolveDir: root, sourcefile: 'sea-entry.js', loader: 'js' },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  outfile: path.join(dist, 'sea-main.cjs'),
  logOverride: { 'empty-import-meta': 'silent' },
  logLevel: 'warning'
});
const config = path.join(dist, 'sea-config.json');
await fs.writeFile(config, JSON.stringify({ main: path.join(dist, 'sea-main.cjs'), output: path.join(dist, 'sea-prep.blob'), disableExperimentalSEAWarning: true, useCodeCache: false }));
function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`${command} failed with exit code ${result.status}`);
}
run(buildNode, ['--experimental-sea-config', config]);
await fs.copyFile(buildNode, binary);
await fs.chmod(binary, 0o755);
if (process.platform === 'darwin') run('codesign', ['--remove-signature', binary]);
run(path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'postject.cmd' : 'postject'), [binary, 'NODE_SEA_BLOB', path.join(dist, 'sea-prep.blob'), '--sentinel-fuse', 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2', ...(process.platform === 'darwin' ? ['--macho-segment-name', 'NODE_SEA'] : [])]);
if (process.platform === 'darwin') run('codesign', ['--sign', '-', binary]);
console.log(`Built ${binary}`);
